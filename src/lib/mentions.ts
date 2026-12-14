export type MentionCandidate = {
  user_id?: string;
  userId?: string;
  id?: string;
  username?: string | null;
  fullName?: string | null;
  name?: string | null;
  displayName?: string | null;
  profile?: { name?: string | null; full_name?: string | null } | null;
};

export type SelectedMention = { userId: string; name: string };

export function resolveMentionCandidate(candidate: MentionCandidate): SelectedMention | null {
  const userId = candidate.user_id || candidate.userId || candidate.id;
  const name = candidate.name || candidate.fullName || candidate.profile?.full_name ||
    candidate.username || candidate.displayName || candidate.profile?.name;
  if (!userId || !name?.trim() || name.trim().toLowerCase() === "undefined") return null;
  return { userId, name: name.trim() };
}

export function insertMention(draft: string, candidate: MentionCandidate): {
  text: string;
  mention: SelectedMention;
} | null {
  const mention = resolveMentionCandidate(candidate);
  if (!mention || !/(^|\s)@[^\s@]*$/.test(draft)) return null;
  return {
    text: draft.replace(/@[^\s@]*$/, `@${mention.name} `),
    mention,
  };
}

export function retainedMentions(draft: string, selected: SelectedMention[]): SelectedMention[] {
  return selected.filter(({ name }) => draft.includes(`@${name} `) || draft.endsWith(`@${name}`));
}
