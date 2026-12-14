import assert from "node:assert/strict";
import { test } from "node:test";
import { insertMention, resolveMentionCandidate, retainedMentions } from "../src/lib/mentions.ts";

test("member selection inserts a name with spaces and retains its user ID", () => {
  const selected = insertMention("Please ask @jan", { user_id: "friend-42", name: "Jane Doe" });
  assert.deepEqual(selected, {
    text: "Please ask @Jane Doe ",
    mention: { userId: "friend-42", name: "Jane Doe" },
  });
  assert.deepEqual(retainedMentions(selected.text, [selected.mention]), [selected.mention]);
  assert.deepEqual(retainedMentions("Please ask Jane Doe", [selected.mention]), []);
});

test("member names have safe fallbacks and never insert undefined", () => {
  assert.deepEqual(resolveMentionCandidate({ userId: "friend-7", username: "Maya" }), {
    userId: "friend-7", name: "Maya",
  });
  assert.equal(insertMention("Hi @", { user_id: "friend-8" }), null);
  assert.equal(insertMention("Hi @", { user_id: "friend-8", name: "undefined" }), null);
});
