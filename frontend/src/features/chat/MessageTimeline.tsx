import { Fragment } from "react";
import { Avatar } from "./Avatar";
import { MessageExtras } from "./MessageExtras";
import type { SavedConversation, SavedMessage } from "./useDirectMessaging";

const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const calendar = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

function deliveryStatus(message: SavedMessage, group: boolean) {
  const read = message.receipts?.filter((receipt) => receipt.read_at).length ?? 0;
  const delivered = message.receipts?.filter((receipt) => receipt.delivered_at).length ?? 0;
  if (read) return group ? `Read by ${read}` : "Read";
  if (delivered) return group ? `Delivered to ${delivered}` : "Delivered";
  return "Sent";
}

export function MessageTimeline({
  messages, conversation, userId, unreadCount, onUpdate, onReply, onReport, onImage,
}: {
  messages: SavedMessage[];
  conversation: SavedConversation;
  userId: number;
  unreadCount: number;
  onUpdate: (message: SavedMessage) => void;
  onReply: (message: SavedMessage) => void;
  onReport: (message: SavedMessage) => void;
  onImage: (image: { src: string; alt: string }) => void;
}) {
  const loaded = new Map(messages.map((message) => [message.id, message]));
  const participants = new Map(conversation.participants.map((member) => [member.id, member.name]));
  const unreadId = unreadCount > 0
    ? messages.filter((message) => message.sender?.id !== userId).at(-unreadCount)?.id
    : undefined;

  return messages.map((message, index) => {
    const previous = messages[index - 1];
    const date = new Date(message.created_at);
    const previousDate = previous && new Date(previous.created_at);
    const newDay = !previousDate || previousDate.toDateString() !== date.toDateString();
    const outgoing = message.sender?.id === userId;
    const grouped = !newDay && message.id !== unreadId && message.sender && previous.sender?.id === message.sender.id
      && date.getTime() - previousDate.getTime() < 5 * 60 * 1000;
    const reply = message.reply_to;
    const original = reply && loaded.get(reply.id);
    const canJump = original && !original.deleted_at && !reply?.deleted;

    return (
      <Fragment key={message.id}>
        {newDay && (
          <div className="chat-date-divider">
            <time dateTime={message.created_at}>{calendar.format(date)}</time>
          </div>
        )}
        {message.id === unreadId && <div className="chat-date-divider unread">Unread messages</div>}
        <div
          id={`chat-message-${message.id}`}
          tabIndex={-1}
          className={`chat-message ${outgoing ? "outgoing" : "incoming"}${grouped ? " grouped" : ""}`}
          data-message-id={outgoing ? undefined : message.id}
        >
          {!outgoing && (
            <span className="chat-timeline-avatar">
              {!grouped && <Avatar size="tiny" name={message.sender?.name ?? "Former member"} imageUrl={message.sender?.avatar_url} />}
            </span>
          )}
          <div className="chat-message-content">
            {conversation.type === "group" && !outgoing && !grouped && (
              <span className="chat-message-author">{message.sender?.name || "Former member"}</span>
            )}
            {reply && (
              <button
                type="button"
                className="chat-reply-preview"
                disabled={!canJump}
                title={canJump ? "Jump to original message" : "Original message unavailable in loaded history"}
                onClick={() => {
                  const target = document.getElementById(`chat-message-${reply.id}`);
                  target?.focus({ preventScroll: true });
                  target?.scrollIntoView({ block: "center" });
                }}
              >
                <strong>{reply.sender_id === userId ? "You" : original?.sender?.name || participants.get(reply.sender_id) || "Former member"}</strong>
                <span>{reply.deleted ? "Message deleted" : reply.body || "Attachment"}</span>
              </button>
            )}
            <MessageExtras
              message={message}
              userId={userId}
              canSend={conversation.can_send}
              onUpdate={onUpdate}
              onReply={() => onReply(message)}
              onReport={() => onReport(message)}
              onImage={onImage}
            />
            <div className="chat-message-meta">
              {message.edited_at && !message.deleted_at && <span>Edited</span>}
              <time dateTime={message.created_at} title={date.toLocaleString()}>{clock.format(date)}</time>
              {outgoing && <span aria-label="Message status">{deliveryStatus(message, conversation.type === "group")}</span>}
            </div>
          </div>
        </div>
      </Fragment>
    );
  });
}
