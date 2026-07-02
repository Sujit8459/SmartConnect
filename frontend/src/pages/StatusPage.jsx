import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import toast from "react-hot-toast";

const STORY_DURATION_MS = {
  text: 5000,
  image: 5000,
  video: null, // Will be set dynamically from video metadata
  audio: null,
};

const RING = {
  unseen: "#22c55e",
  seen: "#94a3b8",
  self: "var(--accent)",
};

const inputStyle = {
  width: "100%",
  background: "var(--bg-elevated)",
  border: "1px solid var(--bg-border)",
  borderRadius: 12,
  padding: "10px 12px",
  color: "var(--text-primary)",
  outline: "none",
  boxSizing: "border-box",
};

function renderStatusPreview(status) {
  if (status.type === "text") {
    return (
      <div
        style={{
          padding: "8px",
          color: "var(--text-primary)",
          fontSize: 12,
          minHeight: 46,
        }}
      >
        {status.text || "Text status"}
      </div>
    );
  }
  if (status.type === "image") {
    return (
      <img
        src={status.mediaUrl}
        alt="status"
        style={{ width: "100%", height: 80, objectFit: "cover" }}
      />
    );
  }
  if (status.type === "video") {
    return (
      <video
        src={status.mediaUrl}
        style={{ width: "100%", height: 80, objectFit: "cover" }}
        muted
      />
    );
  }
  return <audio src={status.mediaUrl} controls style={{ width: "100%" }} />;
}

function renderStoryContent(status, videoRef, onVideoLoaded) {
  if (!status)
    return <p style={{ color: "var(--text-faint)" }}>No status found.</p>;
  if (status.type === "text") {
    return (
      <div
        style={{
          minHeight: 280,
          borderRadius: 18,
          background:
            "linear-gradient(135deg, rgba(17,24,39,0.98), rgba(37,99,235,0.35))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 28,
          color: "#fff",
          fontSize: 24,
          fontWeight: 600,
          whiteSpace: "pre-wrap",
          textAlign: "center",
        }}
      >
        {status.text || "(Empty)"}
      </div>
    );
  }
  if (status.type === "image") {
    return (
      <img
        src={status.mediaUrl}
        alt="status"
        style={{
          width: "100%",
          borderRadius: 16,
          maxHeight: 460,
          objectFit: "contain",
        }}
      />
    );
  }
  if (status.type === "video") {
    return (
      <video
        ref={videoRef}
        src={status.mediaUrl}
        autoPlay
        muted
        controls
        onLoadedMetadata={onVideoLoaded}
        style={{ width: "100%", borderRadius: 16, maxHeight: 460 }}
      />
    );
  }
  return (
    <audio src={status.mediaUrl} controls autoPlay style={{ width: "100%" }} />
  );
}

export default function StatusPage() {
  const navigate = useNavigate();
  const [statusFeed, setStatusFeed] = useState([]);
  const [selfStatus, setSelfStatus] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowShowing, setNowShowing] = useState(null);
  const [storyPaused, setStoryPaused] = useState(false);
  const [storyProgress, setStoryProgress] = useState(0);
  const [replyText, setReplyText] = useState("");

  const [newStatus, setNewStatus] = useState({
    type: "text",
    text: "",
    mediaFiles: [],
    audienceMode: "contacts",
    audienceUsers: [],
  });
  const [statusLoading, setStatusLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewerModal, setViewerModal] = useState(null);
  const [videoDuration, setVideoDuration] = useState(null);
  const mediaInputRef = useRef(null);
  const videoRef = useRef(null);

  const sortedFeed = useMemo(() => statusFeed, [statusFeed]);
  const currentStatus = nowShowing?.user?.statuses?.[nowShowing.index] || null;

  const handleStatusFile = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const tooLarge = files.find((f) => f.size > 50 * 1024 * 1024);
    if (tooLarge) {
      toast.error("Each file must be 50MB or smaller");
      return;
    }

    setNewStatus((p) => ({ ...p, mediaFiles: files }));
  };

  const loadStatuses = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/users/statuses");
      setSelfStatus(data.selfStatus || null);
      setStatusFeed(data.statuses || []);
      setContacts(data.contacts || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load statuses");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const createStatus = async () => {
    if (newStatus.type === "text" && !newStatus.text.trim()) {
      return toast.error("Enter text for your status");
    }
    if (newStatus.type !== "text" && newStatus.mediaFiles.length === 0) {
      return toast.error(`Select one or more ${newStatus.type} files`);
    }

    setStatusLoading(true);
    try {
      if (newStatus.type === "text") {
        await api.post("/users/status", {
          type: "text",
          text: newStatus.text.trim(),
          audienceMode: newStatus.audienceMode,
          audienceUsers: newStatus.audienceUsers,
        });
      } else {
        for (const mediaFile of newStatus.mediaFiles) {
          const formData = new FormData();
          formData.append("file", mediaFile);
          const upload = await api.post("/upload/media", formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });

          await api.post("/users/status", {
            type: newStatus.type,
            text: newStatus.text.trim(),
            mediaUrl: upload.data.url,
            mediaMimeType: upload.data.resourceType,
            audienceMode: newStatus.audienceMode,
            audienceUsers: newStatus.audienceUsers,
          });
        }
      }

      setNewStatus({
        type: "text",
        text: "",
        mediaFiles: [],
        audienceMode: "contacts",
        audienceUsers: [],
      });
      await loadStatuses();
      setShowCreateModal(false);
      toast.success("Status posted successfully");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to post status");
    } finally {
      setStatusLoading(false);
    }
  };

  const markStatusSeen = async (statusId) => {
    try {
      await api.post(`/users/status/${statusId}/view`);
      setStatusFeed((prev) =>
        prev.map((item) => ({
          ...item,
          statuses: item.statuses.map((status) =>
            status._id === statusId ? { ...status, isSeen: true } : status,
          ),
          hasUnseen: item.statuses.some((status) =>
            status._id === statusId ? false : !status.isSeen,
          ),
        })),
      );
    } catch {
      // no-op
    }
  };

  const openStory = (user, startIndex = 0) => {
    const targetStatus = user.statuses?.[startIndex];
    if (!user.self && targetStatus?._id) markStatusSeen(targetStatus._id);
    setReplyText("");
    setStoryPaused(false);
    setStoryProgress(0);
    setVideoDuration(null);
    setNowShowing({ user, index: startIndex });
  };

  const closeStory = () => {
    setNowShowing(null);
    setReplyText("");
    setStoryPaused(false);
    setStoryProgress(0);
    setVideoDuration(null);
  };

  const fetchStatusViewers = async (statusId) => {
    try {
      const { data } = await api.get(`/users/status/${statusId}/views`);
      setViewerModal({ statusId, viewers: data.viewers || [] });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load viewers");
    }
  };

  const deleteStatus = async (statusId) => {
    try {
      await api.delete(`/users/status/${statusId}`);
      toast.success("Status deleted successfully");
      await loadStatuses();
      closeStory();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete status");
    }
  };

  const showNext = useCallback(() => {
    setNowShowing((current) => {
      if (!current) return null;
      const nextIndex = current.index + 1;
      if (nextIndex < current.user.statuses.length) {
        const nextStatus = current.user.statuses[nextIndex];
        if (!current.user.self && nextStatus?._id)
          markStatusSeen(nextStatus._id);
        return { ...current, index: nextIndex };
      }
      const currentUserIdx = sortedFeed.findIndex(
        (item) => item.userId === current.user.userId,
      );
      if (currentUserIdx >= 0 && currentUserIdx < sortedFeed.length - 1) {
        const nextUser = sortedFeed[currentUserIdx + 1];
        if (!nextUser.self && nextUser.statuses?.[0]?._id)
          markStatusSeen(nextUser.statuses[0]._id);
        return { user: nextUser, index: 0 };
      }
      return null;
    });
  }, [sortedFeed]);

  const showPrev = useCallback(() => {
    setNowShowing((current) => {
      if (!current) return null;
      if (current.index > 0) {
        const prevStatus = current.user.statuses[current.index - 1];
        if (!current.user.self && prevStatus?._id)
          markStatusSeen(prevStatus._id);
        return { ...current, index: current.index - 1 };
      }
      const currentUserIdx = sortedFeed.findIndex(
        (item) => item.userId === current.user.userId,
      );
      if (currentUserIdx > 0) {
        const prevUser = sortedFeed[currentUserIdx - 1];
        const lastStatus = prevUser.statuses?.[prevUser.statuses.length - 1];
        if (!prevUser.self && lastStatus?._id) markStatusSeen(lastStatus._id);
        return { user: prevUser, index: prevUser.statuses.length - 1 };
      }
      return current;
    });
  }, [sortedFeed]);

  useEffect(() => {
    if (!nowShowing || !currentStatus) return undefined;
    setStoryProgress(0);
    const duration =
      currentStatus.type === "video"
        ? videoDuration
          ? videoDuration * 1000
          : 10000
        : STORY_DURATION_MS[currentStatus.type] || 5000;
    let elapsed = 0;
    const timer = setInterval(() => {
      if (storyPaused) return;
      elapsed += 100;
      const nextProgress = Math.min((elapsed / duration) * 100, 100);
      setStoryProgress(nextProgress);
      if (nextProgress >= 100) {
        clearInterval(timer);
        showNext();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [nowShowing, currentStatus, storyPaused, showNext, videoDuration]);

  const toggleAudienceUser = (userId) => {
    setNewStatus((prev) => ({
      ...prev,
      audienceUsers: prev.audienceUsers.includes(userId)
        ? prev.audienceUsers.filter((id) => id !== userId)
        : [...prev.audienceUsers, userId],
    }));
  };

  const replyToStatus = () => {
    if (!nowShowing?.user?.chatId || nowShowing.user.self) return;
    const trimmed = replyText.trim();
    const fallbackPreview =
      currentStatus?.type === "text"
        ? currentStatus?.text || "status"
        : `[${currentStatus?.type || "status"}]`;
    navigate(`/chats/${nowShowing.user.chatId}`, {
      state: {
        draftText: trimmed || `Replying to your status: ${fallbackPreview}`,
      },
    });
    closeStory();
  };

  const getRingColor = (item) => {
    if (item.self) return RING.self;
    return item.hasUnseen ? RING.unseen : RING.seen;
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-base)",
      }}
    >
      <div
        style={{
          padding: 16,
          borderBottom: "1px solid var(--bg-border)",
          background: "var(--bg-surface)",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--text-primary)" }}>
          Status
        </h1>
        <p
          style={{
            margin: "4px 0 0",
            color: "var(--text-faint)",
            fontSize: 13,
          }}
        >
          Photo, video, and text updates that disappear in 24 hours.
        </p>
      </div>

      <div
        style={{
          padding: 16,
          borderBottom: "1px solid var(--bg-border)",
          background: "var(--bg-surface)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            maxWidth: 760,
            margin: "0 auto",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: "50%",
                overflow: "hidden",
                border: `3px solid ${selfStatus?.statuses?.length ? RING.self : "var(--bg-border)"}`,
              }}
            >
              <img
                src={
                  selfStatus?.profilePicture?.url ||
                  `https://api.dicebear.com/7.x/thumbs/svg?seed=${selfStatus?.username || "you"}`
                }
                alt="me"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>
            <div>
              <div style={{ color: "var(--text-primary)", fontWeight: 700 }}>My Status</div>
              <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
                {selfStatus?.statuses?.length
                  ? `${selfStatus.statuses.length} active update${selfStatus.statuses.length > 1 ? "s" : ""}`
                  : "Add your first update"}
              </div>
              {selfStatus?.statuses?.length > 0 && (
                <div
                  style={{
                    color: "var(--accent-light, var(--accent))",
                    fontSize: 12,
                    marginTop: 2,
                  }}
                >
                  {selfStatus.statuses[0].seenCount || 0} seen
                  {selfStatus.statuses[0].seenCount > 0 && (
                    <button
                      onClick={() =>
                        fetchStatusViewers(selfStatus.statuses[0]._id)
                      }
                      style={{
                        marginLeft: 8,
                        border: "none",
                        background: "transparent",
                        color: "var(--accent)",
                        cursor: "pointer",
                      }}
                    >
                      Who viewed
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {selfStatus?.statuses?.length > 0 && (
              <button
                onClick={() => openStory(selfStatus)}
                className="btn-secondary"
                style={{ padding: "8px 12px", fontSize: 13 }}
              >
                View mine
              </button>
            )}
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn-primary"
              style={{ padding: "8px 12px", fontSize: 13 }}
            >
              + Add Status
            </button>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 999,
            background: "rgba(0, 0, 0, 0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 520,
              background: "var(--bg-surface)",
              borderRadius: 18,
              padding: 18,
              position: "relative",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <button
              onClick={() => setShowCreateModal(false)}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                background: "none",
                border: "none",
                color: "var(--text-primary)",
                fontSize: 16,
                cursor: "pointer",
              }}
            >
              X
            </button>
            <h2 style={{ margin: "0 0 10px", color: "var(--text-primary)", fontSize: 18 }}>
              Add status
            </h2>
            <p
              style={{
                margin: "0 0 14px",
                color: "var(--text-faint)",
                fontSize: 12,
              }}
            >
              Your status stays live for 24 hours and is shared with the
              audience you choose below.
            </p>

            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              {["text", "image", "video", "audio"].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    setNewStatus((p) => ({
                      ...p,
                      type,
                      mediaFiles: [],
                      text: "",
                    }))
                  }
                  style={{
                    flex: 1,
                    padding: "8px 10px",
                    borderRadius: 10,
                    border:
                      newStatus.type === type
                        ? "1px solid var(--accent)"
                        : "1px solid var(--bg-border)",
                    background:
                      newStatus.type === type
                        ? "var(--accent-dim, var(--accent))"
                        : "var(--bg-elevated)",
                    color:
                      newStatus.type === type ? "#fff" : "var(--text-primary)",
                    cursor: "pointer",
                    textTransform: "capitalize",
                  }}
                >
                  {type}
                </button>
              ))}
            </div>

            {newStatus.type === "text" ? (
              <textarea
                placeholder="Type your status message"
                value={newStatus.text}
                onChange={(e) =>
                  setNewStatus((p) => ({ ...p, text: e.target.value }))
                }
                rows={4}
                style={{ ...inputStyle, resize: "none", marginBottom: 12 }}
              />
            ) : (
              <>
                <textarea
                  placeholder="Add a caption (optional)"
                  value={newStatus.text}
                  onChange={(e) =>
                    setNewStatus((p) => ({ ...p, text: e.target.value }))
                  }
                  rows={3}
                  style={{ ...inputStyle, resize: "none", marginBottom: 10 }}
                />
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: "100%", marginBottom: 10 }}
                  onClick={() => mediaInputRef.current?.click()}
                >
                  Select {newStatus.type} file(s)
                </button>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept={
                    newStatus.type === "text"
                      ? undefined
                      : `${newStatus.type}/*`
                  }
                  onChange={handleStatusFile}
                  style={{ display: "none" }}
                  multiple
                />
                {newStatus.mediaFiles.length > 0 && (
                  <div
                    style={{
                      color: "var(--text-primary)",
                      marginBottom: 12,
                      background: "var(--bg-elevated)",
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <strong>{newStatus.mediaFiles.length}</strong> file(s)
                    selected
                    <ul
                      style={{ paddingLeft: 18, marginTop: 6, marginBottom: 0 }}
                    >
                      {newStatus.mediaFiles.map((f, idx) => (
                        <li key={idx}>{f.name}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            <div style={{ marginBottom: 12 }}>
              <label
                style={{
                  display: "block",
                  color: "var(--text-faint)",
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                Audience
              </label>
              <select
                value={newStatus.audienceMode}
                onChange={(e) =>
                  setNewStatus((p) => ({
                    ...p,
                    audienceMode: e.target.value,
                    audienceUsers: [],
                  }))
                }
                style={inputStyle}
              >
                <option value="contacts">My contacts</option>
                <option value="except">My contacts except...</option>
                <option value="only">Only share with...</option>
              </select>
            </div>

            {newStatus.audienceMode !== "contacts" && (
              <div
                style={{
                  background: "var(--bg-elevated)",
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 14,
                }}
              >
                <p
                  style={{
                    color: "var(--text-faint)",
                    fontSize: 12,
                    margin: "0 0 10px",
                  }}
                >
                  {newStatus.audienceMode === "except"
                    ? "Choose contacts to hide this status from."
                    : "Choose the contacts allowed to see this status."}
                </p>
                {contacts.length === 0 ? (
                  <p
                    style={{
                      color: "var(--text-faint)",
                      fontSize: 12,
                      margin: 0,
                    }}
                  >
                    No contacts available yet.
                  </p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gap: 8,
                      maxHeight: 180,
                      overflowY: "auto",
                    }}
                  >
                    {contacts.map((contact) => (
                      <label
                        key={contact.userId}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          color: "var(--text-primary)",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={newStatus.audienceUsers.includes(
                            contact.userId,
                          )}
                          onChange={() => toggleAudienceUser(contact.userId)}
                        />
                        <img
                          src={
                            contact.profilePicture?.url ||
                            `https://api.dicebear.com/7.x/thumbs/svg?seed=${contact.username}`
                          }
                          alt=""
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            objectFit: "cover",
                          }}
                        />
                        <span>{contact.username}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={createStatus}
              className="btn-primary"
              disabled={statusLoading}
              style={{ width: "100%", padding: "10px", fontSize: 14 }}
            >
              {statusLoading ? "Posting..." : "Post status"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-faint)",
          }}
        >
          Loading statuses...
        </div>
      ) : (
        <div style={{ padding: 16, overflowY: "auto", flex: 1 }}>
          {statusFeed.length === 0 ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-faint)",
                minHeight: 240,
              }}
            >
              {selfStatus
                ? "No friends have posted a status recently."
                : "No statuses available right now."}
            </div>
          ) : (
            <>
              <div
                style={{
                  marginBottom: 10,
                  color: "var(--text-faint)",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Recent updates
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  marginBottom: 12,
                  overflowX: "auto",
                  paddingBottom: 4,
                }}
              >
                {statusFeed.map((item) => (
                  <button
                    key={item.userId}
                    onClick={() => openStory(item)}
                    style={{
                      border: "none",
                      background: "none",
                      cursor: "pointer",
                      textAlign: "center",
                      minWidth: 76,
                    }}
                  >
                    <div
                      style={{
                        width: 66,
                        height: 66,
                        borderRadius: "50%",
                        border: `3px solid ${getRingColor(item)}`,
                        padding: 2,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <img
                        src={
                          item.profilePicture?.url ||
                          `https://api.dicebear.com/7.x/thumbs/svg?seed=${item.username}`
                        }
                        alt="avatar"
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: "50%",
                          objectFit: "cover",
                        }}
                      />
                    </div>
                    <p
                      style={{
                        margin: "6px 0 0",
                        color: "var(--text-primary)",
                        fontSize: 12,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: 76,
                      }}
                    >
                      {item.username}
                    </p>
                  </button>
                ))}
              </div>

              <div style={{ display: "grid", gap: 12 }}>
                {statusFeed.map((item) => (
                  <div
                    key={item.userId}
                    style={{
                      borderRadius: 14,
                      border: "1px solid var(--bg-border)",
                      background: "var(--bg-surface)",
                      padding: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: "50%",
                          border: `2px solid ${getRingColor(item)}`,
                          padding: 2,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={
                            item.profilePicture?.url ||
                            `https://api.dicebear.com/7.x/thumbs/svg?seed=${item.username}`
                          }
                          alt="avatar"
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: "50%",
                            objectFit: "cover",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {item.username}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: item.hasUnseen
                              ? "var(--online, #22c55e)"
                              : "var(--text-faint)",
                          }}
                        >
                          {item.hasUnseen ? "Unseen updates" : "Viewed"} •{" "}
                          {item.statuses.length} status
                          {item.statuses.length > 1 ? "es" : ""}
                        </span>
                      </div>
                      <button
                        onClick={() => openStory(item)}
                        className="btn-primary"
                        style={{
                          marginLeft: "auto",
                          padding: "6px 10px",
                          fontSize: 12,
                        }}
                      >
                        View
                      </button>
                    </div>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {item.statuses.slice(0, 3).map((st) => (
                        <div
                          key={st._id}
                          style={{
                            flex: "1 1 30%",
                            minWidth: 80,
                            maxWidth: 120,
                            borderRadius: 10,
                            overflow: "hidden",
                            background: "var(--bg-elevated)",
                            border: `1px solid ${st.isSeen ? "var(--bg-border)" : "rgba(34,197,94,0.4)"}`,
                            position: "relative",
                          }}
                        >
                          {renderStatusPreview(st)}
                          {item.self && (
                            <button
                              onClick={() => deleteStatus(st._id)}
                              style={{
                                position: "absolute",
                                top: 4,
                                right: 4,
                                background: "rgba(0, 0, 0, 0.6)",
                                border: "none",
                                color: "#fff",
                                borderRadius: "50%",
                                width: 24,
                                height: 24,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: "pointer",
                                fontSize: 12,
                              }}
                              title="Delete status"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {viewerModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0, 0, 0, 0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 380,
              background: "var(--bg-surface)",
              borderRadius: 14,
              padding: 16,
              position: "relative",
            }}
          >
            <button
              onClick={() => setViewerModal(null)}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                background: "none",
                border: "none",
                color: "var(--text-primary)",
                fontSize: 16,
                cursor: "pointer",
              }}
            >
              X
            </button>
            <h3 style={{ margin: 0, color: "var(--text-primary)", fontSize: 16 }}>
              Seen by ({viewerModal.viewers?.length || 0})
            </h3>
            <div style={{ marginTop: 10, maxHeight: 240, overflowY: "auto" }}>
              {viewerModal.viewers?.length ? (
                viewerModal.viewers.map((v) => (
                  <div
                    key={v._id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 0",
                      borderBottom: "1px solid var(--bg-border)",
                    }}
                  >
                    <img
                      src={
                        v.profilePicture?.url ||
                        `https://api.dicebear.com/7.x/thumbs/svg?seed=${v.username}`
                      }
                      alt={v.username}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: "50%",
                        objectFit: "cover",
                      }}
                    />
                    <span style={{ color: "var(--text-primary)", fontSize: 13 }}>
                      {v.username}
                    </span>
                  </div>
                ))
              ) : (
                <p style={{ color: "var(--text-faint)", margin: "10px 0 0" }}>
                  No viewers yet
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {nowShowing && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 999,
            background: "rgba(3,7,18,0.92)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            padding: 16,
          }}
          onMouseDown={() => setStoryPaused(true)}
          onMouseUp={() => setStoryPaused(false)}
          onTouchStart={() => setStoryPaused(true)}
          onTouchEnd={() => setStoryPaused(false)}
        >
          <div style={{ position: "absolute", right: 16, top: 16 }}>
            <button
              onClick={closeStory}
              style={{
                background: "none",
                border: "1px solid var(--text-primary)",
                color: "var(--text-primary)",
                borderRadius: 20,
                padding: "6px 12px",
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>

          <div
            style={{
              width: "calc(100% - 32px)",
              maxWidth: 760,
              borderRadius: 18,
              background: "var(--bg-surface)",
              boxShadow: "0 8px 30px rgba(0,0,0,0.45)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "12px 14px",
                display: "flex",
                gap: 6,
                background: "rgba(255,255,255,0.03)",
              }}
            >
              {nowShowing.user.statuses.map((status, idx) => {
                const progress =
                  idx < nowShowing.index
                    ? 100
                    : idx === nowShowing.index
                      ? storyProgress
                      : 0;
                return (
                  <div
                    key={status._id}
                    style={{
                      flex: 1,
                      height: 4,
                      background: "rgba(255,255,255,0.16)",
                      borderRadius: 999,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${progress}%`,
                        height: "100%",
                        background: "#fff",
                        transition: storyPaused ? "none" : "width 0.1s linear",
                      }}
                    />
                  </div>
                );
              })}
            </div>

            <div
              style={{
                padding: "10px 14px",
                borderBottom: "1px solid var(--bg-border)",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <img
                src={
                  nowShowing.user.profilePicture?.url ||
                  `https://api.dicebear.com/7.x/thumbs/svg?seed=${nowShowing.user.username}`
                }
                alt=""
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  objectFit: "cover",
                }}
              />
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: 0, fontSize: 16, color: "var(--text-primary)" }}>
                  {nowShowing.user.username}
                </h2>
                <p
                  style={{
                    margin: "2px 0 0",
                    fontSize: 12,
                    color: "var(--text-faint)",
                  }}
                >
                  {nowShowing.index + 1} / {nowShowing.user.statuses.length}
                </p>
              </div>
              <span
                style={{
                  color: storyPaused ? "var(--warning, #f59e0b)" : "var(--text-faint)",
                  fontSize: 12,
                }}
              >
                {storyPaused ? "Paused" : "Playing"}
              </span>
              {nowShowing.user.self && currentStatus?._id && (
                <button
                  onClick={() => deleteStatus(currentStatus._id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--danger, #ef4444)",
                    cursor: "pointer",
                    fontSize: 16,
                    padding: "4px 8px",
                  }}
                  title="Delete this status"
                >
                  🗑️
                </button>
              )}
            </div>

            <div
              style={{
                padding: 14,
                minHeight: 320,
                maxHeight: "65vh",
                overflow: "auto",
              }}
            >
              {renderStoryContent(currentStatus, videoRef, () => {
                if (videoRef.current) {
                  setVideoDuration(videoRef.current.duration);
                }
              })}
              {currentStatus?.text && currentStatus.type !== "text" && (
                <p style={{ marginTop: 12, color: "var(--text-primary)" }}>
                  {currentStatus.text}
                </p>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                padding: 12,
                borderTop: "1px solid var(--bg-border)",
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={showPrev}
                style={{
                  flex: 1,
                  minWidth: 110,
                  padding: "8px 12px",
                  borderRadius: 10,
                  border: "1px solid var(--bg-border)",
                  background: "var(--bg-base)",
                  color: "var(--text-primary)", // Theme-ready text
                  cursor: "pointer",
                }}
              >
                Prev
              </button>
              <button
                onClick={() => setStoryPaused((p) => !p)}
                style={{
                  flex: 1,
                  minWidth: 110,
                  padding: "8px 12px",
                  borderRadius: 10,
                  border: "1px solid var(--bg-border)",
                  background: "var(--bg-elevated)",
                  color: "var(--text-primary)", // Theme-ready text
                  cursor: "pointer",
                }}
              >
                {storyPaused ? "Resume" : "Pause"}
              </button>
              <button
                onClick={showNext}
                style={{
                  flex: 1,
                  minWidth: 110,
                  padding: "8px 12px",
                  borderRadius: 10,
                  border: "1px solid var(--bg-border)",
                  background: "var(--accent)",
                  color: "var(--bg-surface, #000)", // Keeps deep contrast against primary accent fill
                  cursor: "pointer",
                }}
              >
                Next
              </button>
            </div>

            {!nowShowing.user.self && (
              <div
                style={{
                  padding: 12,
                  borderTop: "1px solid var(--bg-border)",
                  display: "flex",
                  gap: 8,
                }}
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${nowShowing.user.username}'s status`}
                  style={{ ...inputStyle, flex: 1 }}
                />
                <button
                  onClick={replyToStatus}
                  className="btn-primary"
                  style={{ padding: "10px 14px", whiteSpace: "nowrap" }}
                >
                  Reply in Chat
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}