import { useId, useRef, useState } from "react";
import { Download, FileText, Copy, Ellipsis, Flag, Pencil, Reply, Smile, Trash2 } from "lucide-react";
import { mutate, errorMessage } from "../../lib/auth";
import { useAuth } from "../../store/auth";
import type { SavedMessage } from "./useDirectMessaging";
import { Modal } from "./Modal";
import { emoji } from "./emoji";
export function MessageExtras({
  message,
  userId,
  canSend,
  onUpdate,
  onReport,
  onReply,
  onImage,
}: {
  message: SavedMessage;
  userId: number;
  canSend: boolean;
  onUpdate: (message: SavedMessage) => void;
  onReport: () => void;
  onReply?: () => void;
  onImage?: (image: { src: string; alt: string }) => void;
}) {
  const [picker, setPicker] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function react(value: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const exists = message.reactions?.some(
        (item) => item.user_id === userId && item.emoji === value,
      );
      const response = await mutate<{ data: SavedMessage }>(
        exists ? "delete" : "put",
        `/messages/${message.id}/reactions`,
        { emoji: value },
        { "X-Chat-Account": String(userId) },
      );
      if (useAuth.getState().user?.id === userId) onUpdate(response.data);
      setPicker(false);
    } catch (error) {
      if (useAuth.getState().user?.id === userId) setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const [action, setAction] = useState<"edit" | "delete" | null>(null);
  const [body, setBody] = useState("");
  const actionLock = useRef(false);
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  async function change() {
    if (actionLock.current || !action) return;
    actionLock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await mutate<{ data: SavedMessage }>(
        action === "delete" ? "delete" : "patch",
        `/messages/${message.id}`,
        action === "edit" ? { body } : undefined,
        { "X-Chat-Account": String(userId) },
      );
      if (useAuth.getState().user?.id === userId) {
        onUpdate(response.data);
        setAction(null);
      }
    } catch (error) {
      if (useAuth.getState().user?.id === userId) setError(errorMessage(error));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  if (message.deleted_at)
    return <p className="chat-deleted-message">Message deleted</p>;
  const counts = new Map<string, number>();
  message.reactions?.forEach((item) =>
    counts.set(item.emoji, (counts.get(item.emoji) ?? 0) + 1),
  );
  const ownMessage = message.sender?.id === userId;
  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message.body ?? "");
      menu.current?.hidePopover?.();
      setError("");
    } catch {
      menu.current?.hidePopover?.();
      setError("Could not copy the message.");
    }
  }
  return (
    <div className="chat-message-extras">
      <div className="chat-message-row">
        <div className="chat-message-payload">
          {message.body && <div className="chat-bubble">{message.body}</div>}
          {message.attachments?.map((file) => (
            <div key={file.id} className="chat-attachment">
              {file.kind === "image" && (
                onImage ? (
                  <button className="chat-attachment-preview" type="button" aria-label={`View image: ${file.name}`} onClick={() => onImage({ src: file.url, alt: file.name })}>
                    <AttachmentImage src={file.url} name={file.name} />
                  </button>
                ) : (
                  <a href={file.url} target="_blank" rel="noreferrer">
                    <AttachmentImage src={file.url} name={file.name} />
                  </a>
                )
              )}
              {file.kind === "voice" && (
                <audio
                  controls
                  preload="none"
                  src={file.url}
                  aria-label={`Voice message: ${file.name}`}
                />
              )}
              <a className="chat-attachment-download" href={file.url} download={file.name}>
                <FileText size={16} aria-hidden="true" />
                <span>{file.name} · {Math.ceil(file.size / 1024)} KB</span>
                <Download size={15} aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
        <div className="chat-message-tools">
          <button
            type="button"
            disabled={!canSend || busy}
            aria-label={`React to message ${message.id}`}
            aria-expanded={picker}
            onClick={() => setPicker(!picker)}
          >
            <Smile size={16} aria-hidden="true" />
          </button>
          {canSend && onReply && (
            <button
              type="button"
              aria-label={`Reply to message ${message.id}`}
              onClick={onReply}
            >
              <Reply size={16} aria-hidden="true" />
            </button>
          )}
          {(message.body || message.sender) && (
            <>
              <button
                type="button"
                aria-label={`More actions for message ${message.id}`}
                popoverTarget={menuId}
              >
                <Ellipsis size={16} aria-hidden="true" />
              </button>
              <div
                className="chat-message-menu"
                id={menuId}
                popover="auto"
                ref={menu}
              >
                <time dateTime={message.created_at}>
                  {new Date(message.created_at).toLocaleString()}
                </time>
                {message.body && (
                  <button type="button" onClick={() => void copyMessage()}>
                    Copy text <Copy size={15} aria-hidden="true" />
                  </button>
                )}
                {ownMessage && (
                  <>
                    {canSend && (message.type === "text" || !message.type) && (
                      <button
                        type="button"
                        aria-label={`Edit message ${message.id}`}
                        onClick={() => {
                          menu.current?.hidePopover?.();
                          setBody(message.body || "");
                          setAction("edit");
                          setError("");
                        }}
                      >
                        Edit <Pencil size={15} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="chat-message-menu-danger"
                      aria-label={`Delete message ${message.id}`}
                      onClick={() => {
                        menu.current?.hidePopover?.();
                        setAction("delete");
                        setError("");
                      }}
                    >
                      Delete <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </>
                )}
                {message.sender && !ownMessage && (
                  <button
                    type="button"
                    className="chat-message-menu-danger"
                    aria-label={`Report message ${message.id}`}
                    onClick={() => {
                      menu.current?.hidePopover?.();
                      onReport();
                    }}
                  >
                    Report <Flag size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {counts.size > 0 && (
        <div className="chat-reaction-actions">
          {[...counts].map(([value, count]) => (
            <button
              type="button"
              key={value}
              disabled={!canSend || busy}
              aria-label={`${value} reaction, ${count}`}
              aria-pressed={message.reactions?.some(
                (item) => item.emoji === value && item.user_id === userId,
              )}
              onClick={() => void react(value)}
            >
              {value} {count}
            </button>
          ))}
        </div>
      )}
      {picker && (
        <div className="chat-reaction-picker" role="group" aria-label="Reaction choices">
          {emoji.map((value) => (
            <button
              key={value}
              type="button"
              disabled={busy}
              aria-label={`React ${value}`}
              onClick={() => void react(value)}
            >
              {value}
            </button>
          ))}
        </div>
      )}
      {action && (
        <Modal
          title={action === "edit" ? "Edit message" : "Delete message?"}
          onClose={() => {
            if (!actionLock.current) setAction(null);
          }}
        >
          {action === "edit" ? (
            <label>
              Edited message
              <textarea
                value={body}
                maxLength={4000}
                onChange={(event) => setBody(event.target.value)}
              />
            </label>
          ) : (
            <p>
              This removes the message and its attachments from the
              conversation. Reports already submitted retain their selected
              evidence.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className="chat-primary"
            disabled={busy || (action === "edit" && !body.trim())}
            onClick={() => void change()}
          >
            {busy
              ? "Saving…"
              : action === "edit"
                ? "Save edit"
                : "Confirm delete"}
          </button>
        </Modal>
      )}
      {!action && error && <p role="alert">{error}</p>}
    </div>
  );
}

function AttachmentImage({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <span className="chat-attachment-fallback">Image unavailable</span>
    : <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}
