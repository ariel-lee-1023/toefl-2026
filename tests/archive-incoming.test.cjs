// Run with node --test tests/archive-incoming.test.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const full = [1, 2, 3, 4].map(n =>
  `## Q${n} Prompt\nQuestion ${n}\n## Q${n} My Polished Response\nAnswer ${n}`
).join("\n");

function run(t, text, type = "interview") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "test-archive-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const rel = ".github/scripts/archive-incoming.js";
  const script = path.join(root, rel);
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.copyFileSync(path.join(__dirname, "..", rel), script);
  const archive = path.join(root, "polished-5-5-responses");
  const input = path.join(archive, "incoming", type, "demo.txt");
  fs.mkdirSync(path.dirname(input), { recursive: true });
  fs.writeFileSync(input, text);
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8" });
  const out = path.join(archive, type);
  const files = fs.existsSync(out) ? fs.readdirSync(out).map(f => path.join(out, f)) : [];
  return { input, files, result };
}

for (const [name, text] of [
  ["unlabeled text", "A sentence from an interview.\nA second sentence."],
  ["title only", "Title: My weekend"],
  ["missing question", full.split("## Q4 Prompt")[0]],
  ["placeholder answer", full.replace("Answer 3", "...")],
  ["empty prompt", full.replace("Question 1", "")],
]) {
  test(name + " stays in incoming", t => {
    const { input, files, result } = run(t, text);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Interview retained/);
    assert.equal(fs.readFileSync(input, "utf8"), text);
    assert.deepEqual(files, []);
  });
}

test("a complete interview archives all four prompts and answers exactly once", t => {
  const { input, files, result } = run(t, full);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(files.length, 1);
  const saved = fs.readFileSync(files[0], "utf8");
  for (let n = 1; n <= 4; n++) {
    for (const field of ["Question", "Answer"]) {
      assert.equal(saved.split(`${field} ${n}`).length, 2);
    }
  }
  assert.equal(fs.existsSync(input), false);
});

test("email archiving keeps the response", t => {
  const { files, result } = run(t, "Prompt: Write a note.\nPolished Response: A test email.", "write-an-email");
  assert.equal(result.status, 0, result.stderr);
  assert.match(fs.readFileSync(files[0], "utf8"), /A test email/);
});
