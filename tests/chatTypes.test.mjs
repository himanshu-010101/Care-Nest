import assert from "node:assert/strict";
import { test } from "node:test";
import { chatsOfType } from "../src/lib/chatTypes.ts";

test("code, email, and phone friend chats stay in Friends", () => {
  const records = [
    { id: "code", chat_type: "friend_chat" },
    { id: "email", chat_type: "friend_chat" },
    { id: "phone", chat_type: "friend_chat" },
    { id: "booking", chat_type: "care_family_group" },
    { id: "legacy" },
  ];
  assert.deepEqual(chatsOfType(records, "friend_chat").map((chat) => chat.id), ["code", "email", "phone"]);
  assert.deepEqual(chatsOfType(records, "care_family_group").map((chat) => chat.id), ["booking"]);
});

test("an accepted booking group remains in CareFamily after adding a friend", () => {
  const group = {
    id: "accepted-booking",
    chat_type: "care_family_group",
    members: ["service_user", "service_member"],
  };
  const afterAddingFriend = { ...group, members: [...group.members, "invited_friend"] };
  assert.deepEqual(chatsOfType([afterAddingFriend], "friend_chat"), []);
  assert.deepEqual(chatsOfType([afterAddingFriend], "care_family_group"), [afterAddingFriend]);
});
