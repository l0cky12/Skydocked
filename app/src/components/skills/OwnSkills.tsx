import { useEffect, useRef, useState } from "react";
import { matchesCatalog } from "../../core/skills/packs";
import { slugOf, sourceOf } from "../../core/skills/slug";
import type { Skill, SkillSummary } from "../../core/skills/types";
import { troubleOf } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { skills, useSkills } from "../../ui/skills";
import { Buttons, Item, Loading, None, SettingField, Sheet, Sure, Tell, useItems } from "../dialogs/setting-parts";
import { Section } from "../dialogs/setting-rows";
import { Icon } from "../Icon";
import { Problems } from "./reading";

const FOLDER = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const ownItem = (slug: string) => `own:${slug}`;

const focusSoon = (selector: string) => setTimeout(() => document.querySelector<HTMLElement>(`.skills-look ${selector}`)?.focus());

interface EditorProps {
  readonly skill: Skill | null;
  readonly onCancel: () => void;
  readonly onSaved: (slug: string) => void;
}

function Editor({ skill, onCancel, onSaved }: EditorProps) {
  const [name, setName] = useState(skill?.name ?? "");
  const [typedFolder, setFolder] = useState<string | null>(null);
  const [when, setWhen] = useState(skill?.description ?? "");
  const [text, setText] = useState(skill?.instructions ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    /* A skill that opens late must not interrupt the one that the user already writes. */
    if (!document.activeElement?.closest(".skill-sheet")) box.current?.querySelector("input")?.focus();
  }, []);

  const folder = typedFolder ?? slugOf(name);
  const isFolderOk = skill !== null || FOLDER.test(folder);
  const missing = (value: string, label: string) => (tried && !value.trim() ? `Fill in “${label}”.` : undefined);

  const save = async () => {
    setTried(true);
    if (!name.trim() || !when.trim() || !text.trim() || !isFolderOk) {
      setTimeout(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const typed = { name: name.trim(), description: when.trim(), instructions: text.trim() };
    setBusy(true);
    setTrouble(null);
    try {
      const { slug } = await (skill ? skills.save(skill.slug, typed, skill.version) : skills.create(folder, typed));
      toast(`Saved ${typed.name}`);
      onSaved(slug);
    } catch (error) {
      setTrouble(troubleOf(error));
      setBusy(false);
    }
  };

  return (
    <div className="skill-sheet" ref={box}>
      <Sheet title={skill ? `Edit ${skill.name}` : "New skill"} confirm="Save skill" disabled={busy} onSubmit={() => void save()} onCancel={onCancel}>
        <div className="s-two">
          <SettingField label="Name" trouble={missing(name, "Name")}>
            {(ids) => <input {...ids} name="name" maxLength={80} autoComplete="off" value={name} onChange={({ target }) => setName(target.value)} />}
          </SettingField>
          {skill ? (
            <div className="s-field"><span className="s-label">Saved in</span><code className="skill-path">{sourceOf(skill.slug)}</code></div>
          ) : (
            <SettingField
              label="Folder" note="Lowercase letters and digits, with single hyphens between them"
              trouble={tried && !isFolderOk ? "Use lowercase letters, digits and single hyphens, such as write-an-invitation." : undefined}
            >
              {(ids) => <input {...ids} name="folder" maxLength={64} autoComplete="off" spellCheck={false} value={folder} onChange={({ target }) => setFolder(target.value)} />}
            </SettingField>
          )}
        </div>
        <SettingField label="When to use it" trouble={missing(when, "When to use it")}>
          {(ids) => <input {...ids} name="description" maxLength={1024} autoComplete="off" value={when} onChange={({ target }) => setWhen(target.value)} />}
        </SettingField>
        <SettingField
          label="Instructions, in Markdown" trouble={missing(text, "Instructions, in Markdown")}
          note={skill && skill.files.length > 0 ? `Helper files: ${skill.files.join(", ")}` : undefined}
        >
          {(ids) => <textarea {...ids} name="instructions" rows={7} value={text} onChange={({ target }) => setText(target.value)} />}
        </SettingField>
        {trouble && <Tell kind="bad">{trouble}</Tell>}
      </Sheet>
    </div>
  );
}

type Work = { readonly kind: "opening" } | { readonly kind: "edit"; readonly skill: Skill } | { readonly kind: "delete"; readonly busy: boolean };

function OwnSkill({ slug, name }: SkillSummary) {
  const [work, setWork] = useState<Work | null>(null);
  const { setItem } = useItems();
  const leave = (action: "edit-skill" | "delete-skill") => {
    setWork(null);
    focusSoon(`[data-action="${action}"]`);
  };
  const edit = () => {
    setWork({ kind: "opening" });
    void skills.read(slug).then(
      (skill) => setWork({ kind: "edit", skill }),
      (error: unknown) => {
        setWork(null);
        toast(troubleOf(error));
      },
    );
  };
  const remove = () => {
    setWork({ kind: "delete", busy: true });
    void skills.remove(slug).then(
      () => {
        setItem(null);
        toast(`Deleted ${name}`);
        focusSoon('[data-action="new-skill"]');
      },
      (error: unknown) => {
        leave("delete-skill");
        toast(troubleOf(error));
      },
    );
  };
  if (work?.kind === "edit") return <Editor skill={work.skill} onCancel={() => leave("edit-skill")} onSaved={() => leave("edit-skill")} />;
  if (work?.kind === "delete") return (
    <Sure confirm="Delete" busy={work.busy} onConfirm={remove} onCancel={() => leave("delete-skill")}>
      Delete {name}? This deletes its folder with every file in it. You cannot undo it.
    </Sure>
  );
  const isOpening = work !== null;
  return (
    <Buttons end>
      <button type="button" className="pill" data-action="delete-skill" disabled={isOpening} onClick={() => setWork({ kind: "delete", busy: false })}>Delete</button>
      {/* A disabled button would drop the focus. */}
      <button type="button" className="pill" data-action="edit-skill" aria-disabled={isOpening} onClick={() => !isOpening && edit()}>Edit</button>
    </Buttons>
  );
}

export function OwnSkills({ query }: { query: string }) {
  const { list, trouble } = useSkills();
  const [isNew, setNew] = useState(false);
  const own = list?.skills.filter(({ provider, name, description, slug }) => !provider && matchesCatalog(query, name, description, slug)) ?? [];
  const broken = list?.broken.filter(({ folder, problem }) => matchesCatalog(query, folder, problem)) ?? [];
  const retry = () => {
    void skills.load();
    focusSoon('[data-action="new-skill"]');
  };
  return (
    <Section
      title="Your own skills"
      about="A skill teaches your Bots how to do one job. In a chat, choose + and Use a skill. “Manage skills” there opens this page."
      side={<button type="button" className="pill" data-action="new-skill" aria-expanded={isNew} onClick={() => setNew(true)}><Icon name="plus" size={16} />New skill</button>}
    >
      {isNew && (
        <Editor
          skill={null}
          onCancel={() => {
            setNew(false);
            focusSoon('[data-action="new-skill"]');
          }}
          onSaved={(slug) => {
            setNew(false);
            focusSoon(`[data-item="${ownItem(slug)}"] .s-item-head`);
          }}
        />
      )}
      {trouble && <Tell kind="bad" side={<button type="button" className="pill" data-action="retry-skills" onClick={retry}>Try again</button>}>{trouble}</Tell>}
      {!list && !trouble && <Loading what="your skills" />}
      {own.map((skill) => (
        <Item key={skill.slug} id={ownItem(skill.slug)} icon="star" label={<bdi>{skill.name}</bdi>} note={<bdi>{skill.description}</bdi>}>
          <OwnSkill {...skill} />
        </Item>
      ))}
      {list && own.length === 0 && !isNew && <None>{query ? "No matching skills" : "No skills yet. Write your own, or connect a pack below."}</None>}
      <Problems broken={broken} />
    </Section>
  );
}
