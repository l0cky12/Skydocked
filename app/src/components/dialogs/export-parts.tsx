import type { TransferFile } from "../../core/transfer";
import { saveFile } from "../../ui/actions";
import { openSettingDialog } from "./setting-dialog";
import { Row } from "./setting-rows";

export function saveArchive(file: TransferFile) {
  saveFile({ ...file, name: file.name.replace(/\.json$/, "-archive.json") });
}

export const TOO_BIG = "This export is too big to import again";

export function ExportParts({ file }: { file: TransferFile }) {
  const parts = file.parts ?? [];
  return (
    <>
      <p className="s-about" role="alert">
        {file.warning}{parts.some((part) => !part.warning) && " Save the parts and import each one."}
      </p>
      {parts.map((part, index) => (
        <Row key={part.name} label={`Part ${index + 1} of ${parts.length}`} note={part.warning ? `${part.warning} This part cannot be imported.` : "Can be imported again"}>
          <button type="button" className="pill" onClick={() => part.warning ? saveArchive(part) : saveFile(part)}>
            {part.warning ? "Save archive only" : `Save part ${index + 1}`}
          </button>
        </Row>
      ))}
      <Row label="Archive only" note="The whole export in one file. You cannot import it here.">
        <button type="button" className="pill" onClick={() => saveArchive(file)}>Save full archive</button>
      </Row>
    </>
  );
}

export function saveTransfer(file: TransferFile) {
  if (!file.warning) return saveFile(file);
  openSettingDialog({ title: TOO_BIG, body: <ExportParts file={file} /> });
}
