import { useRef, useState, type FormEvent } from "react";
import { errorMessage, mutate, type User } from "../../lib/auth";
import { useAuth } from "../../store/auth";
import { Avatar } from "../chat/Avatar";

export function ProfilePicture({ user }: { user: User }) {
  const input = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function save(method: "post" | "delete", image?: File) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const data = image ? new FormData() : undefined;
      if (data && image) data.append("image", image);
      const response = await mutate<{ data: User }>(method, "/profile/picture", data, {
        "X-Chat-Account": String(user.id),
      });
      const current = useAuth.getState().user;
      if (current?.id !== user.id) return;
      useAuth.getState().setUser({ ...current, avatar_url: response.data.avatar_url });
      if (input.current) input.current.value = "";
      setFile(null);
      setStatus(image ? "Profile picture updated." : "Profile picture removed.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (file) void save("post", file);
  }

  return (
    <form className="profile-picture" onSubmit={upload} aria-label="Profile picture settings">
      <div className="profile-picture-preview" role="img" aria-label={user.avatar_url ? "Current profile picture" : "Profile initials"}>
        <Avatar name={user.name} imageUrl={user.avatar_url} />
      </div>
      <div className="profile-picture-controls">
        <label>
          Profile picture
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setError("");
              setStatus("");
            }}
          />
        </label>
        <small>JPEG, PNG, or WebP up to 5 MB.</small>
        <div className="profile-picture-actions">
          <button type="submit" className="primary" disabled={!file || busy}>
            {busy && file ? "Uploading..." : "Upload picture"}
          </button>
          {user.avatar_url && (
            <button type="button" className="outline-button" disabled={busy} onClick={() => void save("delete")}>
              Remove picture
            </button>
          )}
        </div>
        {status && <p role="status">{status}</p>}
        {error && <p className="profile-picture-error" role="alert">{error}</p>}
      </div>
    </form>
  );
}
