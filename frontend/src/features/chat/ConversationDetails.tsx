import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Modal } from "./Modal";

export function ConversationDetails({ wide, title, onClose, children }: {
  wide: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!wide) {
    return (
      <Modal title={title} onClose={onClose} className="chat-details-drawer" id="conversation-details" closeLabel="Close conversation details">
        {children}
      </Modal>
    );
  }
  return (
    <aside id="conversation-details" className="chat-details" aria-label="Conversation details">
      <div className="chat-details-title">
        <h2>{title}</h2>
        <button type="button" className="chat-icon-button" aria-label="Close conversation details" onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      {children}
    </aside>
  );
}
