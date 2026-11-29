import {
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ChangeEvent,
} from "react";
import {
  Button,
  Card,
  IconFile,
  IconMessage,
  IconUpload,
  SourceBadge,
  Toggle,
  cx,
} from "@shared/ui";
import type { MemoryItem, SourceType } from "../../types/memory";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage } from "../../services/apiClient";
import { createMemoryItem } from "../../services/memoryService";
import { AVAILABLE_SOURCES, type SourceId } from "../../types/sourcePreferences";

interface ConnectedSourcesViewProps {
  items?: MemoryItem[];
  onRefreshFeed?: () => void;
  /** Opens Ask limited to one source type. */
  onAskAboutSource?: (sourceType: SourceType, label: string) => void;
}

const MEMORY_SOURCE_MAP: Partial<Record<SourceId, SourceType>> = {
  webpages: "webpage",
  pdf: "pdf",
  youtube: "youtube",
};

function lastSaved(items: MemoryItem[]): string | null {
  const capturedAt = items[0]?.captured_at;
  if (!capturedAt) return null;
  const seconds = Math.floor((Date.now() - new Date(capturedAt).getTime()) / 1000);
  if (Number.isNaN(seconds)) return null;
  if (seconds < 60) return "just now";
  const [amount, unit] =
    seconds < 3600
      ? [Math.floor(seconds / 60), "min"]
      : seconds < 86400
        ? [Math.floor(seconds / 3600), "hour"]
        : [Math.floor(seconds / 86400), "day"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
}

// What the Ask scope chip says: the content, not the integration's name.
const SCOPE_LABELS: Record<SourceType, string> = {
  webpage: "Your web pages",
  pdf: "Your PDFs",
  youtube: "Your videos",
};

export default function ConnectedSourcesView({
  items = [],
  onRefreshFeed,
  onAskAboutSource,
}: ConnectedSourcesViewProps) {
  const { user, updateSourcePreference } = useAuth();
  // Stored as the "chatgpt" preference; off unless it is exactly "active" (D20).
  const aiChatsOn = user?.source_preferences?.chatgpt === "active";
  const [aiChatsBusy, setAiChatsBusy] = useState(false);
  const [aiChatsError, setAiChatsError] = useState<string | null>(null);

  async function setAiChats(on: boolean) {
    setAiChatsBusy(true);
    setAiChatsError(null);
    try {
      await updateSourcePreference("chatgpt", on ? "active" : "not_connected");
    } catch (err) {
      setAiChatsError(getApiErrorMessage(err, "Could not change this setting. Please try again."));
    } finally {
      setAiChatsBusy(false);
    }
  }

  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sources = useMemo(
    () =>
      AVAILABLE_SOURCES.map((source) => {
        const type = MEMORY_SOURCE_MAP[source.id];
        const saved = items.filter((item) => item.source_type === type);
        return { ...source, type, count: saved.length, lastSaved: lastSaved(saved) };
      }),
    [items],
  );

  async function processFiles(files: FileList | File[]) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadSuccess(null);

    try {
      for (const file of Array.from(files)) {
        let textContent = "";
        let structuredNodes = undefined;

        if (file.name.toLowerCase().endsWith(".pdf")) {
          try {
            // PDF.js is large; load it only when a PDF is actually uploaded.
            const { parsePdf } = await import("../../utils/pdfParser");
            const buffer = await file.arrayBuffer();
            const nodes = await parsePdf(buffer);
            if (nodes && nodes.length > 0) {
              structuredNodes = nodes.slice(0, 5000);
              textContent = structuredNodes.map((n: any) => n.text).join("\n\n");
            } else {
              textContent = `Uploaded PDF document: ${file.name}`;
            }
          } catch (err) {
            console.error("PDF parse error:", err);
            textContent = `Uploaded PDF document: ${file.name}`;
          }
        } else {
          try {
            textContent = await file.text();
          } catch {
            textContent = `Uploaded file document: ${file.name}`;
          }
        }

        textContent = textContent.slice(0, 500_000);

        const isPdf = file.name.toLowerCase().endsWith(".pdf");
        // The API returns the existing memory for a URL it has seen, so each
        // upload gets its own (as notes do): an edited file is saved again.
        const fileName = `${Date.now()}-${encodeURIComponent(file.name)}`;
        await createMemoryItem({
          title: file.name.replace(/\.[^/.]+$/, ""),
          // The API accepts file:// only for PDFs; text and Markdown uploads use
          // Sentiora's own manual-vault URL, as notes do.
          url: isPdf
            ? `file://uploads/${fileName}`
            : `https://sentiora.app/manual/uploads/${fileName}`,
          source_type: isPdf ? "pdf" : "webpage",
          content: textContent || `Uploaded file ${file.name}`,
          author: "Local Upload",
          structured_content: structuredNodes,
        });
      }

      setUploadSuccess(
        `Added ${files.length} ${files.length > 1 ? "files" : "file"} to your memory.`,
      );
      if (onRefreshFeed) onRefreshFeed();
      setTimeout(() => setUploadSuccess(null), 4000);
    } catch (err) {
      console.error("Error uploading file:", err);
      setUploadSuccess("Could not add that file. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files) {
      processFiles(e.dataTransfer.files);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      processFiles(e.target.files);
    }
  }

  return (
    <div className="space-y-6">
      <Card padding="sm" className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-btn bg-accent-soft text-accent-soft-fg">
          <IconFile size={20} />
        </span>
        <div>
          <p className="text-[15px] text-muted">Memories saved</p>
          <p className="text-[20px] font-semibold text-fg">{items.length}</p>
        </div>
      </Card>

      <Card as="section" aria-labelledby="sources-heading" padding="lg">
        <h2 id="sources-heading" className="text-[20px] font-semibold text-fg">
          What you can save
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          Sentiora saves only what you choose. Nothing is saved on its own.
        </p>
        <ul className="mt-5 divide-y divide-line-soft">
          {sources.map((source) => {
            const { type } = source;
            return (
              <li
                key={source.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <SourceBadge type={source.badge} className="mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-semibold text-fg">{source.name}</h3>
                    <p className="mt-0.5 text-[15px] text-muted">{source.howToSave}</p>
                    <p className="mt-0.5 text-[15px] text-muted">
                      {source.count} {source.count === 1 ? "memory" : "memories"}
                      {source.lastSaved ? ` · last saved ${source.lastSaved}` : ""}
                    </p>
                  </div>
                </div>
                {onAskAboutSource && type && source.count > 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    leadingIcon={<IconMessage size={16} />}
                    onClick={() => onAskAboutSource(type, SCOPE_LABELS[type])}
                    className="shrink-0 self-end sm:self-center"
                  >
                    Ask Echo about these
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card as="section" aria-labelledby="ai-chats-heading" padding="lg">
        <h2 id="ai-chats-heading" className="text-[20px] font-semibold text-fg">
          AI chats
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          Off unless you turn it on. Chats can hold private things, so check one before you save
          it. Echo saves only the conversation you have open, only when you click Save now.
        </p>
        <Toggle
          className="mt-3"
          label="Let me save ChatGPT, Claude and Gemini chats"
          checked={aiChatsOn}
          disabled={aiChatsBusy}
          onChange={(on) => void setAiChats(on)}
        />
        <p role={aiChatsError ? "alert" : "status"} className="min-h-[24px] text-[15px] text-link">
          {aiChatsError}
        </p>
      </Card>

      <Card as="section" aria-labelledby="upload-heading" padding="lg">
        <h2 id="upload-heading" className="text-[20px] font-semibold text-fg">
          Upload files
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          Add PDFs, text or Markdown files from your computer.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md"
          multiple
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          disabled={uploading}
          aria-describedby="upload-status"
          className={cx(
            "mt-5 flex w-full flex-col items-center gap-3 rounded-card border-2 border-dashed px-6 py-10 text-center transition-colors",
            dragOver
              ? "border-accent bg-accent-soft"
              : "border-line bg-raised hover:border-muted",
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-fg">
            <IconUpload size={22} />
          </span>
          <span className="text-[16px] font-semibold text-fg">
            {uploading ? "Adding your files…" : "Drop files here, or choose files"}
          </span>
          <span className="text-[15px] text-muted">PDF, TXT or Markdown</span>
        </button>
        <p
          id="upload-status"
          role="status"
          className="mt-3 min-h-[24px] text-[15px] text-fg"
        >
          {uploadSuccess}
        </p>
      </Card>
    </div>
  );
}
