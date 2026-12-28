/**
 * Takes a picture of every screen of an Expo app on an Android emulator.
 *
 * Unit tests cannot show whether a screen still looks right, so an upgrade of Expo or of the shared
 * components needs a look at the real app. This script answers the app's requests with example data,
 * goes through the app the way a person does, and writes a picture and the visible texts of each screen
 * to OUT. The texts of two runs can be compared with diff.
 *
 * It runs in the folder of the app and reads two files there.
 *
 *   app.json                   the name, the scheme and the Android package
 *   scripts/pictures-data.ts   `answers`, what the example server says for each path. A function there
 *                              gets { method, headers, body } and gives { status, headers, body }, for an
 *                              answer that depends on the question, such as a sign-in, or
 *                              `server`, the address of a real server with example data, which the
 *                              job has started before
 *                              `screens`, the pictures to take, one after the other
 *                              `films`, what moves in the app, as short films (optional)
 *                              `failing`, one more picture while the server answers 500 (optional)
 *
 * One entry of `screens` is { name, shows, tab?, link?, row?, type?, into?, back?, pages?, letters? }.
 *
 *   name    of the files
 *   shows   texts that stand there once the data has come
 *   tab     the tab to press first, or a button, by its text or its testID
 *   link    a path of the app to open first, for a screen without a tab
 *   row     something further down the page to press first, by its text or its testID
 *   type    what to write into the first field, or into the one that `into` names
 *   into    the field to write into, by its text, its label or its testID
 *   back    true to press Android's Back button first
 *   pages   how many parts of a long page to keep at most, 1 when it is absent
 *   letters how large the phone sets all letters, 2 for the largest setting of Android. The app starts
 *           again before and after such a screen
 *
 * One entry of `films` is { name, shows, seconds, tab?, link?, row?, type?, into?, back?, swipes? }.
 *
 *   seconds   how long the film is, 180 at most
 *   swipes    how many times to move the page up first, for something further down
 *
 * An emulator in CI has Android's animations switched off, so for the pictures the app is on a phone
 * that asks for less motion. For the films they are switched on, and the app starts again.
 *
 * A screen that does not come is written down with a picture (failed-<name>), and the job goes on with the
 * next one, so one run names all of them. It ends with an error in that case, and it stops early after
 * three such screens in a row, because the app itself is broken then.
 *
 * It needs an emulator with a release build on it, made with EXPO_PUBLIC_API_URL=http://10.0.2.2:3472,
 * which is how an emulator reaches the machine it runs on. action.yml does all of that.
 */
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const OUT = process.env.OUT ?? "app-pictures";
const { name: NAME, scheme: SCHEME, android: { package: APP } } = JSON.parse(readFileSync("app.json", "utf8")).expo;
const { answers = {}, server: real, screens, films = [], failing } = await import(pathToFileURL(resolve("scripts/pictures-data.ts")));
mkdirSync(OUT, { recursive: true });

let broken = false;
const asked = new Set();
let open = 0;
let lastAnswer = 0;
/** No request waits for its answer, and the app had two seconds to show the last one or to ask more. */
const quiet = () => open === 0 && Date.now() - lastAnswer > 2000;
/** What came with a request, as JSON where it is. */
const read = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return text || null;
  }
};
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  asked.add(pathname);
  open++;
  res.on("close", () => {
    open--;
    lastAnswer = Date.now();
  });
  if (real && !broken) {
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(await req.toArray());
    const { host, connection, "content-length": length, ...headers } = req.headers;
    try {
      const said = await fetch(new URL(req.url, real), { method: req.method, headers, body, redirect: "manual" });
      if (said.status >= 500) console.log(`${said.status} for ${pathname}`);
      res.writeHead(said.status, { "Content-Type": said.headers.get("content-type") ?? "application/json" });
      return res.end(Buffer.from(await said.arrayBuffer()));
    } catch (error) {
      console.log(`no answer for ${pathname}. ${error.cause?.code ?? error}`);
      res.writeHead(502, { "Content-Type": "application/json" });
      return res.end('{"error":"no answer"}');
    }
  }
  let said = { status: broken ? 500 : 404, body: { error: "example" } };
  if (!broken && pathname in answers) {
    const answer = answers[pathname];
    if (typeof answer === "function") {
      const question = { method: req.method, headers: req.headers, body: read(Buffer.concat(await req.toArray()).toString()) };
      try {
        said = await answer(question);
      } catch (error) {
        throw new Error(`the answer for ${pathname} in scripts/pictures-data.ts failed. ${error}`, { cause: error });
      }
    } else said = { body: answer };
  }
  res.writeHead(said.status ?? 200, { "Content-Type": "application/json", ...said.headers });
  res.end(JSON.stringify(said.body));
});
await new Promise((ready) => server.listen(3472, "127.0.0.1", ready));

// Never the synchronous form, because the server above could not answer the app while adb runs.
const adb = async (args, encoding, seconds = 60) =>
  (await promisify(execFile)("adb", args, { timeout: seconds * 1000, maxBuffer: 64 << 20, encoding })).stdout;
const shell = async (command, seconds) => (await adb(["shell", command], "utf8", seconds)).replaceAll("\r", "");
const picture = async (name) => writeFileSync(`${OUT}/${name}.png`, await adb(["exec-out", "screencap", "-p"], "buffer"));

/** What is on the screen, as Android's accessibility tree. Empty while something still moves. */
async function screen() {
  try {
    await shell("uiautomator dump /sdcard/screen.xml");
    return await shell("cat /sdcard/screen.xml");
  } catch {
    return "";
  }
}
const plain = (s) => s.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&#10;", " ").replaceAll("&amp;", "&");
const nodes = (xml) =>
  (xml.match(/<node [^>]*>/g) ?? []).map((n) => {
    const value = (name) => plain(new RegExp(` ${name}="([^"]*)"`).exec(n)?.[1] ?? "");
    const [x1, y1, x2, y2] = value("bounds").match(/\d+/g).map(Number);
    return { id: value("resource-id"), kind: value("class"), text: value("text") || value("content-desc"), label: value("content-desc"), x: (x1 + x2) >> 1, y: (y1 + y2) >> 1 };
  });
const texts = (xml) => nodes(xml).map((n) => n.text).filter(Boolean);
const tap = ({ x, y }) => shell(`input tap ${x} ${y}`);

let current = "start";
async function until(what, seconds, check) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) {
    const found = await check();
    if (found) return found;
  }
  await picture(`failed-${current}`);
  writeFileSync(`${OUT}/failed-${current}.xml`, await screen());
  writeFileSync(`${OUT}/failed-${current}-log.txt`, await shell("logcat -d -s ReactNativeJS:V AndroidRuntime:E ActivityManager:I ActivityTaskManager:I | tail -300"));
  throw new Error(`${what} was not there after ${seconds} seconds. The app asked for ${[...asked].join(", ") || "nothing"}`);
}

/** Waits until the screen shows every text, every request has its answer and two looks in a row are the same. */
async function shown(name, expected) {
  let last = "";
  return until(`${name} with ${expected.join(", ")}`, 120, async () => {
    const now = await front();
    // A style can turn a label into capitals, so the case does not count.
    const all = texts(now).join("\n").toLowerCase();
    const ready = now !== "" && now === last && quiet() && expected.every((t) => all.includes(t.toLowerCase()));
    last = now;
    return ready && now;
  });
}

/** Keeps the screen as a picture and a text file, and each further part of a long page as well. */
async function keep({ name, shows, pages = 1 }) {
  let before = "";
  let page = 1;
  for (; page <= pages; page++) {
    // Slow, so the page stops where the finger does and two runs show the same part.
    if (page > 1) await shell("input swipe 540 1700 540 500 2500");
    const now = await shown(name, page === 1 ? shows : []);
    if (now === before) break; // the end of the page
    before = now;
    const all = texts(now);
    const file = page === 1 ? name : `${name}-part-${page}`;
    await picture(file);
    writeFileSync(`${OUT}/${file}.txt`, `${all.join("\n")}\n`);
    console.log(`${file}: ${all.length} texts`);
  }
  // Back to the top, so the next screen can start from the buttons there. A slow emulator loses some of
  // the movements, so it goes on until the page does not move any more.
  const up = () => shell("input swipe 540 700 540 1900 200");
  for (let part = page; part > 2; part--) await up();
  for (let tries = 0, last = ""; page > 2 && tries < 10; tries++) {
    await up();
    const now = await shown(name, []);
    if (now === last) break;
    last = now;
  }
}

const oneLine = (text) => `${text}`.trim().replaceAll("\n", " ");
/**
 * Opens the app, at its start or at a link. A slow emulator sometimes never answers, although the app works,
 * so the app is stopped and opened again. Each try that failed is a warning on the page of the run, because an
 * app that hangs at its first start would pass otherwise and nobody would see it.
 */
async function launch(what, intent) {
  let said = "";
  for (let tries = 1; tries <= 3; tries++) {
    try {
      const answer = await shell(`am start -W ${intent} 2>&1`);
      said = oneLine(answer);
      if (!/^\s*Error/m.test(answer)) return said;
    } catch (error) {
      said = error.killed ? "Android gave no answer for a minute" : oneLine(error.stdout || error.message);
    }
    console.log(`::warning title=The app did not open at once::${`${what} did not open, try ${tries} of 3 for ${current}. ${said}`.replaceAll("%", "%25")}`);
    // When adb itself is silent this fails too, and the sentence after the last try says more than its error.
    await shell(`am force-stop ${APP}`, 20).catch((error) => console.log(`the app could not be stopped. ${oneLine(error.message)}`));
  }
  throw new Error(`${what} did not open in 3 tries. ${said}`);
}
/** Names the activity, because Android does not find an Expo app's by the package alone. */
const start = () => launch("the app", `-n ${APP}/.MainActivity`);
/**
 * The screen once the app is on it. A fresh emulator is slow, and its home screen can stop answering
 * and cover the app with a message. That one is closed, because it would come back after "Wait".
 */
async function front() {
  const xml = await screen();
  const all = nodes(xml);
  const press = (id) => all.find((n) => n.id === `android:id/${id}`);
  const stuck = press("alertTitle")?.text;
  if (stuck && press("aerr_wait")) {
    console.log(stuck);
    await tap(press(stuck.startsWith(NAME) ? "aerr_wait" : "aerr_close"));
  } else if (xml && !xml.includes(`package="${APP}"`)) console.log(`the app is not in front, start again. ${await start()}`);
  else return xml;
  return "";
}
/** The lowest place on the screen where something has this testID or text. */
const find = async (what) =>
  nodes(await front()).filter((n) => n.id === what || n.text === what || n.text.startsWith(`${what},`)).sort((a, b) => b.y - a.y)[0];
const demo = (command) => shell(`am broadcast -a com.android.systemui.demo -e command ${command}`);

// The same status bar in every picture.
await shell("settings put global sysui_demo_allowed 1");
for (const c of ["enter", "clock -e hhmm 1000", "battery -e level 100 -e plugged false", "network -e wifi show -e level 4 -e mobile hide", "notifications -e visible false"]) await demo(c);

await shell(`am force-stop ${APP}`);
await start();
/** Goes to a screen the way a person does. */
async function go({ tab, link, row, type, into, back }) {
  // A screen can repeat the name of its tab in a title, and the tab bar is the lowest place it stands.
  if (tab) await tap(await until(`the tab ${tab}`, 180, () => find(tab)));
  if (link) await launch(`the link ${link}`, `-a android.intent.action.VIEW -d ${SCHEME}://${link} ${APP}`);
  if (row) {
    // A row at the lower edge lies under the tab bar, and a touch there presses the bar. So the page goes
    // on until the row stands above it, or until the page has ended and the row does not move any more.
    let last;
    await tap(await until(`the row ${row}`, 180, async () => {
      const found = await find(row);
      if (found && (found.y < 1900 || found.y === last)) return found;
      last = found?.y;
      if (quiet()) await shell(`input swipe 540 1700 540 ${found ? 1300 : 900} 1500`);
    }));
  }
  if (type) {
    // The words above a field can be the same as its label, so only fields count.
    const named = (n) => !into || [n.id, n.text, n.label].includes(into);
    await tap(await until(`the field ${into ?? "to type in"}`, 60, async () => nodes(await front()).find((n) => n.kind === "android.widget.EditText" && named(n))));
    await shell(`input text ${type.replaceAll(" ", "%s")}`);
    // The keyboard covers half of the screen, and it can come up later than the words.
    const keyboard = async () => /mInputShown=true/.test(await shell("dumpsys input_method"));
    for (let i = 0; i < 5 && !(await keyboard()); i++) await sleep(1000);
    if (await keyboard()) {
      await shell("input keyevent KEYCODE_BACK");
      await until("the end of the keyboard", 20, async () => !(await keyboard()));
    }
  }
  if (back) await shell("input keyevent KEYCODE_BACK");
}

const missing = [];
let inARow = 0;
/** Does one thing for one screen, and writes a failure down instead of ending there. */
async function attempt(name, work) {
  if (inARow === 3) return;
  current = name;
  try {
    await work();
    inARow = 0;
  } catch (error) {
    inARow++;
    missing.push(error.message);
    console.log(error.message);
  }
}
/** Changes a setting of the phone and starts the app again, which reads some of them only then. */
async function set(...settings) {
  for (const setting of settings) await shell(`settings put ${setting}`);
  await shell(`am force-stop ${APP}`);
  await start();
}
const letters = (scale) => set(`system font_scale ${scale}`);
const motion = (scale) => set(...["window_animation", "transition_animation", "animator_duration"].map((what) => `global ${what}_scale ${scale}`));

for (const screen of screens) {
  await attempt(screen.name, async () => {
    try {
      if (screen.letters) await letters(screen.letters);
      await go(screen);
      await keep(screen);
    } finally {
      // Also after a failure, because the later screens would get the large letters too.
      if (screen.letters) await letters(1);
    }
  });
}

if (films.length) {
  await motion(1);
  for (const film of films) {
    await attempt(film.name, async () => {
      await go(film);
      await shown(film.name, film.shows);
      for (let i = 0; i < (film.swipes ?? 0); i++) await shell("input swipe 540 1700 540 500 1500");
      // Two thirds of the screen's size, because the emulator draws and films with the same processor.
      await shell(`screenrecord --size 720x1600 --time-limit ${film.seconds} /sdcard/film.mp4`, film.seconds + 60);
      await adb(["pull", "/sdcard/film.mp4", `${OUT}/${film.name}.mp4`], "utf8");
      console.log(`${film.name}: ${film.seconds} seconds`);
    });
  }
  await motion(0);
}

if (failing) {
  broken = true;
  await attempt(failing.name, async () => {
    await shell(`am force-stop ${APP}`);
    await start();
    await keep(failing);
  });
}

const never = Object.keys(answers).filter((path) => !asked.has(path));
if (never.length) missing.push(`the app never asked for ${never.join(", ")}`);
await demo("exit");
server.close();
if (missing.length) throw new Error(`${missing.length} of the screens did not come.\n${missing.join("\n")}${inARow === 3 ? "\nThe job stopped after three in a row." : ""}`);
