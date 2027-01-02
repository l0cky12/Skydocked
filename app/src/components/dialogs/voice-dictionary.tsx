import { useEffect, useState, type FormEvent } from "react";
import { readWords, withWords } from "../../core/voice/dictionary";
import { troubleOf } from "../../native/bridge";
import { useView, view } from "../../ui/session";
import { sharedWords, useSharedWords } from "../../ui/shared-words";
import { textIn } from "./form";
import { IconButton, None, Tell } from "./setting-parts";
import { Section, setPref } from "./setting-rows";

interface WordListProps {
  title: string;
  name: string;
  words: readonly string[];
  trouble?: string | null;
  onAdd: (words: readonly string[]) => void | Promise<void>;
  onRemove: (word: string) => void | Promise<void>;
}

function WordList({ title, name, words, trouble: loadTrouble, onAdd, onRemove }: WordListProps) {
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const trouble = refused ?? loadTrouble;
  const change = async (act: () => void | Promise<void>) => {
    setBusy(true);
    setRefused(null);
    try {
      await act();
    } catch (error) {
      setRefused(troubleOf(error));
    }
    setBusy(false);
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const typed = textIn(new FormData(form), "words");
    void change(async () => {
      const added = readWords(typed);
      if (added.length === 0) return;
      await onAdd(added);
      form.reset();
    });
  };
  return (
    <>
      <form className="s-add" data-words={name} onSubmit={onSubmit}>
        <input name="words" autoComplete="off" spellCheck={false} placeholder="Words, with commas between" aria-label={`Add to ${title.toLowerCase()}`} />
        <button className="pill" disabled={busy}>Add</button>
      </form>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      {words.length > 0 ? (
        <ul className="s-words" aria-label={title}>
          {words.map((word) => (
            <li key={word}>
              {word}
              <IconButton small icon="close" label={`Remove ${word}`} title="Remove" data-action="remove-word" disabled={busy} onClick={() => void change(() => onRemove(word))} />
            </li>
          ))}
        </ul>
      ) : !trouble && <None>No words yet</None>}
    </>
  );
}

const NONE: readonly string[] = [];
const personalWords = () => view.get().prefs.dictionary ?? NONE;

export function Dictionaries() {
  const personal = useView((v) => v.prefs.dictionary ?? NONE);
  const shared = useSharedWords();
  useEffect(() => void sharedWords.load(), []);
  return (
    <>
      <Section title="Your dictionary" about="Dictation writes these words exactly as you spell them here. They stay on this device.">
        <WordList
          title="Your dictionary" name="personal" words={personal}
          onAdd={(words) => setPref("dictionary", withWords(personalWords(), words))}
          onRemove={(word) => setPref("dictionary", personalWords().filter((each) => each !== word))}
        />
      </Section>
      <Section title="Shared dictionary" about="Saved with this workspace, so every Skydocked app that connects to it uses these words. Your own spelling goes first.">
        <WordList title="Shared dictionary" name="shared" words={shared.words} trouble={shared.trouble} onAdd={sharedWords.add} onRemove={sharedWords.remove} />
      </Section>
    </>
  );
}
