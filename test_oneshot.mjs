import { spawn } from "child_process";
const args = ["gemini", "-y", "--output-format=stream-json"];
const child = spawn(args[0], args.slice(1), {
  env: { ...process.env, CI: "1", TERM: "dumb" },
  stdio: ["pipe", "pipe", "pipe"],
});
let rawOutput = "";
child.stdout.on("data", (c) => { rawOutput += c; });
child.stderr.on("data", (c) => { rawOutput += c; });
child.on("close", (code) => {
  console.log("EXIT:", code);
  console.log("RAW:");
  console.log(rawOutput);
});
child.stdin.write("Hello this is a test prompt\n");
child.stdin.end();
