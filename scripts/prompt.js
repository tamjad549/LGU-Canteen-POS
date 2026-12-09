const readline = require("readline");
const { Writable } = require("stream");
async function ask(question, { secret = false, defaultValue = "" } = {}) {
  if (!process.stdin.isTTY)
    throw new Error("Run this interactive command in a terminal.");
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = readline.createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  process.stdout.write(
    question + (defaultValue ? ` [${defaultValue}]` : "") + ": ",
  );
  muted = secret;
  return new Promise((resolve) =>
    rl.question("", (answer) => {
      rl.close();
      if (secret) process.stdout.write("\n");
      resolve(answer.trim() || defaultValue);
    }),
  );
}
module.exports = { ask };
