import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useTheme } from "../context/ThemeContext";
import api from "../services/api";
import { encryptTextForChat, decryptIncomingText } from "../services/e2e";
import { format, isToday, isYesterday, isSameDay } from "date-fns";
import toast from "react-hot-toast";
import WebRTCCall from "../components/chat/WebRTCCall";
import ReportModal from "../components/shared/ReportModal";
import { confirmAction } from "../utils/uiDialogs";

import { ShieldCheck, Trash2, MessageSquareX, UserMinus, Ban, Flag } from "lucide-react";
/*
  E2E encryption flow (RSA + AES hybrid with legacy fallback):
  - generate local RSA identity keypair with getOrCreateIdentityKeyPair
  - store public key in user profile on server
  - decrypt incoming messages via decryptIncomingText
  - send messages encrypted via encryptTextForChat
 */
/* 
   HELPERS
    */
function DateSeparator({ date }) {
  const d = new Date(date);
  const label = isToday(d)
    ? "Today"
    : isYesterday(d)
      ? "Yesterday"
      : format(d, "MMMM d, yyyy");
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        margin: "12px 0",
      }}
    >
      <div style={{ flex: 1, height: 1, background: "var(--bg-elevated)" }} />
      <span
        style={{
          fontSize: "12px",
          color: "var(--bg-subtle)",
          whiteSpace: "nowrap",
          padding: "2px 10px",
          background: "var(--bg-elevated)",
          borderRadius: 20,
        }}
      >
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: "var(--bg-elevated)" }} />
    </div>
  );
}

/* 
   MAIN COMPONENT
    */
export default function ChatWindow() {
  const { chatId } = useParams();
  const { user } = useAuth();
  const { socket, isOnline } = useSocket();
  const { chatWallpaperStyle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  // decrypted: { [messageId]: string } — populated async
  const [decrypted, setDecrypted] = useState({});
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);

  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [showCall, setShowCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null); // { fromUserId, offer, callType }
  const [showMenu, setShowMenu] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [replyingTo, setReplyingTo] = useState(null); // { _id, sender, content, type }
  const [starredMsgs, setStarredMsgs] = useState(new Set());
  const [pinnedMsgs, setPinnedMsgs] = useState(new Set());
  const [msgMenuId, setMsgMenuId] = useState(null); // which message's context menu is open
  const [forwardModal, setForwardModal] = useState(null); // { msgId, content, type } for forwarding
  const [chatsForForward, setChatsForForward] = useState([]); // list of chats for forward modal

  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const isTypingRef = useRef(false);
  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);
  const fileInput = useRef(null);
  const draftAppliedRef = useRef("");
  // Stable chatId ref so socket callbacks don't capture stale value
  const chatIdRef = useRef(chatId);
  useEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);

  const otherUser = chat?.participants?.find(
    (p) => (p._id || p).toString() !== user._id.toString(),
  );

  /*  Decrypt a batch of messages, merge into state  */
  const decryptBatch = useCallback(
    async (msgs) => {
      if (!msgs?.length || !user?._id) return;
      const result = {};
      for (const m of msgs) {
        if (m.type !== "text") continue;
        const plain = await decryptIncomingText(m, chatIdRef.current, user._id);
        result[m._id] = plain !== null ? plain : "";
      }
      setDecrypted((prev) => ({ ...prev, ...result }));
    },
    [user],
  );

  /*  Initial load  */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [chatRes, msgRes] = await Promise.all([
          api.get(`/chats/${chatId}`),
          api.get(`/messages/${chatId}?page=1`),
        ]);
        if (cancelled) return;
        setChat(chatRes.data.chat);
        setMessages(msgRes.data.messages);
        decryptBatch(msgRes.data.messages);
        if (msgRes.data.messages.length < 50) setHasMore(false);
      } catch {
        toast.error("Failed to load chat");
        navigate("/chats");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [chatId, navigate, decryptBatch]);

  useEffect(() => {
    const draftText = location.state?.draftText;
    if (!draftText || draftAppliedRef.current === `${chatId}:${draftText}`)
      return;
    setText(draftText);
    draftAppliedRef.current = `${chatId}:${draftText}`;
  }, [location.state, chatId]);

  /*  Socket — one listener set, cleaned up on unmount/chatId change  */
  useEffect(() => {
    if (!socket) return;
    socket.emit("join_room", chatId);

    const onMsg = ({ chatId: cId, message }) => {
      if (cId !== chatId) return;
      setMessages((prev) => {
        // Dedup: if message._id already present, skip
        if (prev.some((m) => m._id === message._id)) return prev;
        return [...prev, message];
      });
      decryptBatch([message]);
      api.put("/messages/seen", { chatId }).catch(() => {});
    };
    const onTyping = ({ chatId: cId, isTyping: t }) => {
      if (cId === chatId) setOtherTyping(t);
    };
    const onDel = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    };
    const onUnfriended = ({ chatId: cId }) => {
      if (cId === chatId) {
        toast.error("You have been unfriended");
        navigate("/chats");
      }
    };
    const onEdited = ({ messageId, content }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId ? { ...m, content, isEdited: true } : m,
        ),
      );
      setDecrypted((prev) => ({ ...prev, [messageId]: content }));
    };
    const onIncomingCall = ({
      fromUserId,
      offer,
      chatId: incomingChatId,
      callType,
    }) => {
      if (incomingChatId !== chatIdRef.current) return;
      setIncomingCall({ fromUserId, offer, callType: callType || "audio" });
    };
    
    //menu to delete message and block user
    const menuItemStyle = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  width: "100%",
  padding: "11px 12px",
  border: "none",
  borderRadius: 12,
  background: "transparent",
  cursor: "pointer",
  fontSize: "14px",
  fontWeight: 500,
  textAlign: "left",
  transition: "all .18s ease",
};

const iconBoxStyle = {
  width: 28,
  height: 28,
  borderRadius: 8,
  background: "var(--bg-surface)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};
    socket.on("new_message", onMsg);
    socket.on("typing", onTyping);
    socket.on("message_deleted", onDel);
    socket.on("message_edited", onEdited);
    socket.on("unfriended", onUnfriended);
    socket.on("webrtc_offer", onIncomingCall);

    return () => {
      socket.emit("leave_room", chatId);
      socket.off("new_message", onMsg);
      socket.off("typing", onTyping);
      socket.off("message_deleted", onDel);
      socket.off("message_edited", onEdited);
      socket.off("unfriended", onUnfriended);
      socket.off("webrtc_offer", onIncomingCall);
    };
  }, [socket, chatId, decryptBatch, navigate]);

  /*  Auto-scroll + mark seen  */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  useEffect(() => {
    if (chatId) api.put("/messages/seen", { chatId }).catch(() => {});
  }, [chatId, messages.length]);

  /*  Typing indicator  */
  const handleTyping = (val) => {
    setText(val);
    if (!socket || !otherUser) return;
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("typing_start", {
        chatId,
        toUserId: otherUser._id || otherUser,
      });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit("typing_stop", {
        chatId,
        toUserId: otherUser._id || otherUser,
      });
    }, 1500);
  };

  /*  Send message  */
  const sendMessage = async (e) => {
    e?.preventDefault();
    if (!text.trim() && !mediaFile && !recordedBlob) return;
    setSending(true);
    const sentText = text.trim();
    try {
      const fd = new FormData();

      if (sentText) {
        const encrypted = await encryptTextForChat(sentText, chat, user._id);
        if (encrypted && encrypted.content && encrypted.iv) {
          fd.append("content", encrypted.content);
          fd.append("iv", encrypted.iv);
          if (encrypted.encryptedKeys) {
            fd.append("encryptedKeys", JSON.stringify(encrypted.encryptedKeys));
          }
        } else {
          // Fallback when encryption cannot be completed
          fd.append("content", sentText);
          fd.append("iv", "");
        }
        fd.append("type", "text");
      }

      if (mediaFile) {
        fd.append("media", mediaFile, mediaFile.name);
        if (!sentText) {
          const m = mediaFile.type;
          fd.append(
            "type",
            m.startsWith("image/")
              ? "image"
              : m.startsWith("video/")
                ? "video"
                : "audio",
          );
        }
      } else if (recordedBlob) {
        fd.append("media", recordedBlob, "voice-note.webm");
        if (!sentText) fd.append("type", "voice-note");
      }

      // Add reply reference if replying
      if (replyingTo) {
        fd.append("replyTo", replyingTo._id);
      }

      const { data } = await api.post(`/messages/${chatId}`, fd);
      const newMsg = data.message;

      // Add to messages list (sender's copy — don't wait for socket echo)
      setMessages((prev) => {
        if (prev.some((m) => m._id === newMsg._id)) return prev;
        return [...prev, newMsg];
      });
      // Store decrypted plaintext for sender immediately
      if (sentText) {
        setDecrypted((prev) => ({ ...prev, [newMsg._id]: sentText }));
      }

      setText("");
      setMediaFile(null);
      setMediaPreview(null);
      setRecordedBlob(null);
      setReplyingTo(null); // Clear reply
      if (isTypingRef.current) {
        socket?.emit("typing_stop", {
          chatId,
          toUserId: otherUser?._id || otherUser,
        });
        isTypingRef.current = false;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  /*  Edit message  */
  const editMessage = async () => {
    if (!editingId || !editText.trim()) return;
    try {
      const encrypted = await encryptTextForChat(editText, chat, user._id);
      const fd = new FormData();
      if (encrypted && encrypted.content && encrypted.iv) {
        fd.append("content", encrypted.content);
        fd.append("iv", encrypted.iv);
        if (encrypted.encryptedKeys) {
          fd.append("encryptedKeys", JSON.stringify(encrypted.encryptedKeys));
        }
      } else {
        fd.append("content", editText);
        fd.append("iv", "");
      }
      const { data } = await api.put(`/messages/${editingId}`, fd);
      setMessages((prev) =>
        prev.map((m) =>
          m._id === editingId ? { ...m, ...data.message, isEdited: true } : m,
        ),
      );
      setDecrypted((prev) => ({ ...prev, [editingId]: editText }));
      setEditingId(null);
      setEditText("");
      toast.success("Message updated");
    } catch (err) {
      console.error("Edit error:", err);
      toast.error(err?.response?.data?.message || "Failed to edit message");
    }
  };

  /*  Delete message  */
  const deleteMessage = async (msgId) => {
    try {
      await api.delete(`/messages/${msgId}`);
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
      setMsgMenuId(null);
    } catch {
      toast.error("Failed to delete");
    }
  };

  /*  Delete message for everyone  */
  const deleteForEveryone = async (msgId) => {
    try {
      await api.post(`/messages/${msgId}/delete-for-everyone`);
      setMessages((prev) =>
        prev.map((m) =>
          m._id === msgId ? { ...m, deletedForEveryone: true } : m,
        ),
      );
      toast.success("Message deleted for everyone");
    } catch (err) {
      console.error("Delete error:", err);
      toast.error(
        err?.response?.data?.message || "Failed to delete for everyone",
      );
    }
    setMsgMenuId(null);
  };

  /*  Star/unstar message  */
  const toggleStar = async (msgId) => {
    try {
      if (starredMsgs.has(msgId)) {
        await api.post(`/messages/${msgId}/unstar`);
        const newStarred = new Set(starredMsgs);
        newStarred.delete(msgId);
        setStarredMsgs(newStarred);
        toast.success("Message unstarred");
      } else {
        await api.post(`/messages/${msgId}/star`);
        const newStarred = new Set(starredMsgs);
        newStarred.add(msgId);
        setStarredMsgs(newStarred);
        toast.success("Message starred");
      }
    } catch (err) {
      console.error("Star error:", err);
      toast.error(err?.response?.data?.message || "Failed to star message");
    }
    setMsgMenuId(null);
  };

  /*  Pin/unpin message  */
  const togglePin = async (msgId) => {
    try {
      if (pinnedMsgs.has(msgId)) {
        await api.post(`/messages/${msgId}/unpin`);
        const newPinned = new Set(pinnedMsgs);
        newPinned.delete(msgId);
        setPinnedMsgs(newPinned);
        toast.success("Message unpinned");
      } else {
        await api.post(`/messages/${msgId}/pin`);
        const newPinned = new Set(pinnedMsgs);
        newPinned.add(msgId);
        setPinnedMsgs(newPinned);
        toast.success("Message pinned");
      }
    } catch (err) {
      console.error("Pin error:", err);
      toast.error(err?.response?.data?.message || "Failed to pin message");
    }
    setMsgMenuId(null);
  };

  /*  Copy message text  */
  const copyMessage = (text) => {
    try {
      navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
    setMsgMenuId(null);
  };

  /*  Forward message - open modal to select target chat  */
  const openForwardModal = async (msgId, msgContent, msgType) => {
    try {
      const { data } = await api.get("/chats");
      setChatsForForward(data.chats || []);
      setForwardModal({ msgId, content: msgContent, type: msgType });
    } catch {
      toast.error("Failed to load chats for forwarding");
    }
    setMsgMenuId(null);
  };

  /*  Forward message to selected chat  */
  const forwardMessageToChat = async (targetChatId) => {
    if (!forwardModal) return;
    try {
      const fd = new FormData();
      if (forwardModal.type === "text") {
        const encrypted = await encryptTextForChat(
          forwardModal.content,
          chat,
          user._id,
        );
        if (encrypted && encrypted.content && encrypted.iv) {
          fd.append("content", encrypted.content);
          fd.append("iv", encrypted.iv);
          if (encrypted.encryptedKeys) {
            fd.append("encryptedKeys", JSON.stringify(encrypted.encryptedKeys));
          }
        } else {
          fd.append("content", forwardModal.content);
          fd.append("iv", "");
        }
        fd.append("type", "text");
      } else {
        // For media, we'd need to re-upload the file
        toast.info("Media forwarding will be available soon");
        setForwardModal(null);
        return;
      }

      await api.post(`/messages/${targetChatId}`, fd);
      toast.success("Message forwarded");
      setForwardModal(null);
    } catch {
      toast.error("Failed to forward message");
    }
  };

  /*  File select  */
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) {
      toast.error("Max file size is 100MB");
      return;
    }
    setMediaFile(file);
    setRecordedBlob(null);
    const url = URL.createObjectURL(file);
    if (file.type.startsWith("image/"))
      setMediaPreview({ type: "image", url, name: file.name });
    else if (file.type.startsWith("video/"))
      setMediaPreview({ type: "video", url, name: file.name });
    else if (file.type.startsWith("audio/"))
      setMediaPreview({ type: "audio", url, name: file.name });
    else setMediaPreview({ type: "file", url: null, name: file.name });
    // Reset input so same file can be re-selected
    e.target.value = "";
  };

  /*  Voice recording  */
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const options = mimeType ? { mimeType } : {};
      mediaRecorder.current = new MediaRecorder(stream, options);
      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.current.push(e.data);
      };
      mediaRecorder.current.onstop = () => {
        const blob = new Blob(audioChunks.current, {
          type: mediaRecorder.current.mimeType || "audio/webm",
        });
        setRecordedBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorder.current.start(100); // timeslice every 100ms
      setIsRecording(true);
    } catch (err) {
      toast.error(
        err.name === "NotAllowedError"
          ? "Microphone permission denied — check browser settings"
          : "Could not start recording",
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && mediaRecorder.current.state !== "inactive") {
      mediaRecorder.current.stop();
    }
    setIsRecording(false);
  };

  /*  Chat management  */
  const clearChat = async () => {
    const ok = await confirmAction({
      title: "Clear chat?",
      message: "This removes all messages for you in this chat.",
      confirmText: "Clear",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.post(`/chats/${chatId}/clear`);
      setMessages([]);
      setDecrypted({});
      toast.success("Chat cleared");
    } catch {
      toast.error("Failed to clear chat");
    }
    setShowMenu(false);
  };

  const deleteChat = async () => {
    const ok = await confirmAction({
      title: "Delete chat?",
      message: "All messages will be removed for you.",
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/chats/${chatId}`);
      toast.success("Chat deleted");
      navigate("/chats");
    } catch {
      toast.error("Failed to delete chat");
    }
  };

  const unfriend = async () => {
    const ok = await confirmAction({
      title: `Unfriend @${otherUser?.username}?`,
      message: "You'll need to send a new request to chat again.",
      confirmText: "Unfriend",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.post(`/chats/${chatId}/unfriend`);
      toast.success("Unfriended");
      navigate("/chats");
    } catch {
      toast.error("Failed to unfriend");
    }
  };

  const loadMore = async () => {
    try {
      const next = page + 1;
      const { data } = await api.get(`/messages/${chatId}?page=${next}`);
      if (data.messages.length < 50) setHasMore(false);
      setMessages((prev) => [...data.messages, ...prev]);
      decryptBatch(data.messages);
      setPage(next);
    } catch {}
  };

  /*  Render  */
  if (loading)
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            border: "3px solid var(--accent)",
            borderTopColor: "transparent",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite",
          }}
        />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );

  const online = otherUser && isOnline(otherUser._id || otherUser);

  // Group messages by date
  const grouped = [];
  messages.forEach((msg, i) => {
    const prev = messages[i - 1];
    if (
      !prev ||
      !isSameDay(new Date(msg.createdAt), new Date(prev.createdAt))
    ) {
      grouped.push({
        type: "separator",
        date: msg.createdAt,
        key: `sep-${msg._id}`,
      });
    }
    grouped.push({ type: "message", msg, key: msg._id });
  });

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-base)",
      }}
    >
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 16px",
          background: "var(--glass-bg)",
backdropFilter: "blur(16px)",
borderBottom: "1px solid var(--bg-border)",
boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
          position: "relative",
          zIndex: 10,
        }}
      >
        <button
          onClick={() => navigate("/chats")}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-faint)",
            cursor: "pointer",
            padding: 4,
            display: "flex",
          }}
        >
          <svg
            width="22"
            height="22"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
        <div style={{ position: "relative" }}>
          <img
            src={
              otherUser?.profilePicture?.url ||
              `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`
            }
            style={{
              width: 42,
              height: 42,
              borderRadius: "50%",
              objectFit: "cover",
            }}
            alt=""
          />
          {online && (
            <span
              style={{
                position: "absolute",
                bottom: 1,
                right: 1,
                width: 11,
                height: 11,
                background: "var(--online)",
                borderRadius: "50%",
                border: "2px solid var(--bg-surface)",
              }}
            />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            style={{
              fontWeight: 600,
              color: "var(--text-primary)",
              fontSize: "15px",
            }}
          >
            {otherUser?.username}
          </p>
          <p
  style={{
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "12px",
    color: otherTyping ? "var(--online)" : "var(--text-faint)",
  }}
>
  {!otherTyping && online && (
    <span
      style={{
        width: 8,
        height: 8,
        borderRadius: "50%",
        background: "var(--online)",
      }}
    />
  )}

  {otherTyping
    ? "Typing..."
    : online
      ? "Active now"
      : otherUser?.lastSeen
        ? `Last seen ${format(new Date(otherUser.lastSeen), "h:mm a")}`
        : "Offline"}
</p>
        </div>

        <span
  title="End-to-End Encrypted"
  style={{
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "11px",
    fontWeight: 600,
    color: "var(--online)",
    background: "rgba(52,211,153,0.12)",
    border: "1px solid rgba(52,211,153,0.25)",
    borderRadius: 999,
    padding: "4px 10px",
  }}
>
  <ShieldCheck size={12} />
  Encrypted
</span>

        <button
          onClick={() => setShowCall("audio")}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-faint)",
            cursor: "pointer",
            padding: 8,
          }}
          title="Voice call"
        >
          <svg
            width="20"
            height="20"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
            />
          </svg>
        </button>
        <button
          onClick={() => setShowCall("video")}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-faint)",
            cursor: "pointer",
            padding: 8,
          }}
          title="Video call"
        >
          <svg
            width="20"
            height="20"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
        </button>

        <div style={{ position: "relative" }}>
          <button
            onClick={() => setShowMenu((p) => !p)}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-faint)",
              cursor: "pointer",
              padding: 8,
            }}
          >
            <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
            </svg>
          </button>
          {showMenu && (
  <div
    style={{
      position: "absolute",
      right: 0,
      top: "calc(100% + 8px)",
      background: "var(--bg-elevated)",
      backdropFilter: "blur(16px)",
      border: "1px solid var(--bg-border)",
      borderRadius: 16,
      padding: 8,
      zIndex: 50,
      width: 240,
      overflow:"hidden",
      boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
      transformOrigin: "top right",
      animation: "menuPop 0.15s ease",
    }}
  >
    {/* Safe actions */}
    {[
      { icon: <MessageSquareX size={16} />, label: "Clear Chat",  action: clearChat  },
      { icon: <Trash2         size={16} />, label: "Delete Chat", action: deleteChat },
    ].map(({ icon, label, action }) => (
      <button
  key={label}
  onClick={action}
  className="menu-item"
  style={{
    display: "flex",
    alignItems: "center",
    gap: 12,
    width: "100%",
    padding: "11px 12px",
    background: "none",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    color: "var(--text-secondary)",
    fontSize: "14px",
    fontWeight: 500,
    textAlign: "left",
    transition: "all 0.15s",
  }}
>
        <span
  style={{
    width: 28,
    height: 28,
    borderRadius: 8,
    background: "var(--bg-surface)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  }}
>
  {icon}
</span>
        {label}
      </button>
    ))}

    {/* Divider */}
    <div
  style={{
    height: 1,
    background: "var(--bg-border)",
    margin: "4px 6px",
  }}
/>

    {/* Destructive actions */}
    {[
      { icon: <UserMinus size={16} />, label: "Unfriend",    action: unfriend },
      { icon: <Ban       size={16} />, label: "Block User",  action: async () => { await api.post(`/blocks/${otherUser?._id}`).catch(() => {}); toast.success("User blocked"); navigate("/chats"); } },
      { icon: <Flag      size={16} />, label: "Report User", action: () => { setShowReport(true); setShowMenu(false); } },
    ].map(({ icon, label, action }) => (
      <button
  key={label}
  onClick={action}
  className="menu-item-danger"
  style={{
    display: "flex",
    alignItems: "center",
    gap: 12,
    width: "100%",
    padding: "11px 12px",
    background: "none",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    color: "var(--danger)",
    fontSize: "14px",
    fontWeight: 500,
    textAlign: "left",
    transition: "all 0.15s",
  }}
>
        <span
  style={{
    width: 28,
    height: 28,
    borderRadius: 8,
    background: "rgba(239,68,68,0.12)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  }}
>
  {icon}
</span>
        {label}
      </button>
    ))}
  </div>
)}
        </div>
      </header>

      {/* Messages area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "12px 16px",
          ...chatWallpaperStyle,
        }}
        onClick={() => setShowMenu(false)}
      >
        {hasMore && (
          <div style={{ textAlign: "center", marginBottom: 12 }}>
            <button
              onClick={loadMore}
              style={{
                background: "none",
                border: "none",
                color: "var(--accent)",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Load older messages
            </button>
          </div>
        )}

        {grouped.map((item) => {
          if (item.type === "separator")
            return <DateSeparator key={item.key} date={item.date} />;
          const { msg } = item;
          const isOwn =
            (msg.sender?._id || msg.sender)?.toString() === user._id.toString();

          // Display logic:
          // - Text messages: use decrypted map; if not yet resolved show placeholder
          // - Media messages: no text to decrypt
          let displayContent = "";
          if (msg.type === "text") {
            if (decrypted[msg._id] !== undefined) {
              displayContent = decrypted[msg._id] || "[Unable to decrypt]";
            } else {
              displayContent = "..."; // still decrypting
            }
          }

          // Check if message is deleted for everyone
          if (msg.deletedForEveryone) {
            return (
              <div
                key={msg._id}
                style={{
                  display: "flex",
                  justifyContent: isOwn ? "flex-end" : "flex-start",
                  marginBottom: 12,
                  alignItems: "flex-start",
                  gap: 10,
                }}
              >
                {!isOwn && (
                  <img
                    src={
                      otherUser?.profilePicture?.url ||
                      `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`
                    }
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 50,
                      objectFit: "cover",
                      flexShrink: 0,
                      border: "2px solid var(--accent-light)",
                      marginTop: 2,
                    }}
                    alt=""
                  />
                )}
                <div
                  style={{
                    maxWidth: "72%",
                    width: "fit-content",
                    opacity: 0.6,
                  }}
                >
                  <div
                    className={isOwn ? "bubble-own" : "bubble-other"}
                    style={{ padding: "10px 14px", fontStyle: "italic", borderRadius: 18 }}
                  >
                    <p
                      style={{
                        fontSize: "13px",
                        margin: 0,
                        color: "var(--text-faint)",
                      }}
                    >
                      This message was deleted
                    </p>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg._id}
              style={{
                display: "flex",
                justifyContent: isOwn ? "flex-end" : "flex-start",
                marginBottom: 12,
                alignItems: "flex-start",
                gap: 10,
              }}
            >
              {!isOwn && (
                <img
                  src={
                    otherUser?.profilePicture?.url ||
                    `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`
                  }
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 50,
                    objectFit: "cover",
                    flexShrink: 0,
                    border: "2px solid var(--accent-light)",
                    marginTop: 2,
                  }}
                  alt=""
                />
              )}
              <div
                style={{
                  maxWidth: "72%",
                  width: "fit-content",
                  position: "relative",
                }}
              >
                {/* Reply quote */}
                {msg.replyTo && (
                  <div
                    style={{
                      background: "rgba(100,150,255,0.08)",
                      borderLeft: "3px solid var(--accent)",
                      padding: "8px 10px",
                      borderRadius: "6px",
                      marginBottom: 6,
                    }}
                  >
                    <p
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "var(--accent)",
                        margin: "0 0 3px 0",
                      }}
                    >
                      ↩️ {msg.replyTo.sender?.username || "User"}
                    </p>
                    <p
                      style={{
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                        margin: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: 220,
                      }}
                    >
                      {msg.replyTo.type === "text"
                        ? decrypted[msg.replyTo._id] ||
                          msg.replyTo.content ||
                          "..."
                        : `📎 ${msg.replyTo.type}`}
                    </p>
                  </div>
                )}

                <div
                  className={isOwn ? "bubble-own" : "bubble-other"}
                  style={{
                    padding:
                      msg.type === "image" || msg.type === "video"
                        ? "6px"
                        : "10px 14px",
                    position: "relative",
                    borderRadius: msg.type === "image" || msg.type === "video" ? 16 : 18,
                    boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
                    width: "fit-content",
                    maxWidth: "100%",
                  }}
                >
                  {msg.type === "text" && (
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: 1.5,
                        margin: 0,
                        opacity: displayContent === "..." ? 0.5 : 1,
                        wordBreak: "break-word",
                        wordWrap: "break-word",
                      }}
                    >
                      {displayContent}
                    </p>
                  )}
                  {msg.type === "image" && msg.mediaUrl && (
                    <img
                      src={msg.mediaUrl}
                      style={{
                        maxWidth: 280,
                        maxHeight: 220,
                        borderRadius: 16,
                        display: "block",
                        cursor: "pointer",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                      }}
                      onClick={() => window.open(msg.mediaUrl, "_blank")}
                      alt="img"
                    />
                  )}
                  {(msg.type === "voice-note" || msg.type === "audio") &&
                    msg.mediaUrl && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          minWidth: 200,
                        }}
                      >
                        <svg
                          width="18"
                          height="18"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="2"
                          style={{ flexShrink: 0 }}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                          />
                        </svg>
                        <audio
                          controls
                          preload="metadata"
                          src={msg.mediaUrl}
                          style={{
                            height: 36,
                            flex: 1,
                            accentColor: "var(--accent-light)",
                          }}
                        />
                      </div>
                    )}
                  {msg.type === "video" && msg.mediaUrl && (
                    <video
                      src={msg.mediaUrl}
                      controls
                      preload="metadata"
                      style={{
                        maxWidth: 280,
                        maxHeight: 220,
                        borderRadius: 16,
                        display: "block",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                      }}
                    />
                  )}
                  {msg.isEdited && (
                    <span
                      style={{
                        fontSize: "10px",
                        color: "var(--text-faint)",
                        marginLeft: 6,
                      }}
                    >
                      (edited)
                    </span>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 4,
                    padding: isOwn ? "0 4px 0 0" : "0 0 0 4px",
                    justifyContent: isOwn ? "flex-end" : "flex-start",
                  }}
                >
                  {starredMsgs.has(msg._id) && (
                    <span style={{ fontSize: 13, marginRight: 2 }}>⭐</span>
                  )}
                  <span style={{ fontSize: "12px", color: "var(--text-faint)", fontWeight: 500 }}>
                    {format(new Date(msg.createdAt), "h:mm a")}
                  </span>
                  {isOwn && (
                    <span
                      style={{
                        fontSize: "11px",
                        color:
                          msg.seenBy?.length > 0
                            ? "var(--online)"
                            : "var(--bg-subtle)",
                      }}
                    >
                      {msg.seenBy?.length > 0 ? (
                        <svg
                          width="12"
                          height="12"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <svg
                          width="12"
                          height="12"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                  )}

                  {/* Message context menu button */}
                  <div style={{ position: "relative" }}>
                    <button
                      onClick={() =>
                        setMsgMenuId(msgMenuId === msg._id ? null : msg._id)
                      }
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setMsgMenuId(msgMenuId === msg._id ? null : msg._id);
                      }}
                      style={{
                        background:
                          msgMenuId === msg._id
                            ? "rgba(100,150,255,0.2)"
                            : "transparent",
                        border: "none",
                        color:
                          msgMenuId === msg._id
                            ? "var(--accent)"
                            : "var(--text-faint)",
                        cursor: "pointer",
                        padding: "4px 6px",
                        display: "flex",
                        fontSize: 20,
                        fontWeight: "bold",
                        borderRadius: 6,
                        transition: "all 0.2s ease",
                      }}
                      title="Message options"
                      onMouseEnter={(e) => {
                        if (msgMenuId !== msg._id) {
                          e.target.style.background = "rgba(100,100,100,0.1)";
                          e.target.style.color = "var(--text-primary)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (msgMenuId !== msg._id) {
                          e.target.style.background = "transparent";
                          e.target.style.color = "var(--text-faint)";
                        }
                      }}
                    >
                      ⋮
                    </button>

                    {msgMenuId === msg._id && (
                      <div
                        style={{
                          position: "absolute",
                          right: isOwn ? 0 : "auto",
                          left: isOwn ? "auto" : 0,
                          top: "100%",
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--bg-border)",
                          borderRadius: 12,
                          padding: 6,
                          zIndex: 100,
                          minWidth: 180,
                          boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
                          marginTop: 4,
                        }}
                      >
                        {/* Reply option */}
                        <button
                          onClick={() => {
                            setReplyingTo({
                              _id: msg._id,
                              sender: msg.sender,
                              content: displayContent || msg.content,
                              type: msg.type,
                            });
                            setMsgMenuId(null);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            width: "100%",
                            padding: "9px 12px",
                            background: "none",
                            border: "none",
                            borderRadius: 8,
                            cursor: "pointer",
                            color: "var(--text-secondary)",
                            fontSize: "13px",
                            textAlign: "left",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.target.style.background = "var(--bg-surface)")
                          }
                          onMouseLeave={(e) =>
                            (e.target.style.background = "none")
                          }
                        >
                          ↩️ Reply
                        </button>

                        {/* Copy option (only for text messages) */}
                        {msg.type === "text" && displayContent && (
                          <button
                            onClick={() => copyMessage(displayContent)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              width: "100%",
                              padding: "9px 12px",
                              background: "none",
                              border: "none",
                              borderRadius: 8,
                              cursor: "pointer",
                              color: "var(--text-secondary)",
                              fontSize: "13px",
                              textAlign: "left",
                              transition: "background 0.2s",
                            }}
                            onMouseEnter={(e) =>
                              (e.target.style.background = "var(--bg-surface)")
                            }
                            onMouseLeave={(e) =>
                              (e.target.style.background = "none")
                            }
                          >
                            📋 Copy
                          </button>
                        )}

                        {/* Forward option */}
                        <button
                          onClick={() =>
                            openForwardModal(
                              msg._id,
                              displayContent || msg.content,
                              msg.type,
                            )
                          }
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            width: "100%",
                            padding: "9px 12px",
                            background: "none",
                            border: "none",
                            borderRadius: 8,
                            cursor: "pointer",
                            color: "var(--text-secondary)",
                            fontSize: "13px",
                            textAlign: "left",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.target.style.background = "var(--bg-surface)")
                          }
                          onMouseLeave={(e) =>
                            (e.target.style.background = "none")
                          }
                        >
                          ↗️ Forward
                        </button>

                        {/* Pin option */}
                        <button
                          onClick={() => togglePin(msg._id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            width: "100%",
                            padding: "9px 12px",
                            background: "none",
                            border: "none",
                            borderRadius: 8,
                            cursor: "pointer",
                            color: "var(--text-secondary)",
                            fontSize: "13px",
                            textAlign: "left",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.target.style.background = "var(--bg-surface)")
                          }
                          onMouseLeave={(e) =>
                            (e.target.style.background = "none")
                          }
                        >
                          {pinnedMsgs.has(msg._id) ? "📌 Unpin" : "📌 Pin"}
                        </button>

                        {/* Star option */}
                        <button
                          onClick={() => toggleStar(msg._id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            width: "100%",
                            padding: "9px 12px",
                            background: "none",
                            border: "none",
                            borderRadius: 8,
                            cursor: "pointer",
                            color: "var(--text-secondary)",
                            fontSize: "13px",
                            textAlign: "left",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.target.style.background = "var(--bg-surface)")
                          }
                          onMouseLeave={(e) =>
                            (e.target.style.background = "none")
                          }
                        >
                          {starredMsgs.has(msg._id) ? "⭐ Unstar" : "⭐ Star"}
                        </button>

                        {/* Edit option (only for own text messages) */}
                        {isOwn && msg.type === "text" && (
                          <button
                            onClick={() => {
                              setEditingId(msg._id);
                              setEditText(displayContent);
                              setMsgMenuId(null);
                              // Scroll to input
                              setTimeout(
                                () =>
                                  bottomRef.current?.scrollIntoView({
                                    behavior: "smooth",
                                  }),
                                100,
                              );
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              width: "100%",
                              padding: "9px 12px",
                              background: "none",
                              border: "none",
                              borderRadius: 8,
                              cursor: "pointer",
                              color: "var(--text-secondary)",
                              fontSize: "13px",
                              textAlign: "left",
                              transition: "background 0.2s",
                            }}
                            onMouseEnter={(e) =>
                              (e.target.style.background = "var(--bg-surface)")
                            }
                            onMouseLeave={(e) =>
                              (e.target.style.background = "none")
                            }
                          >
                            Edit
                          </button>
                        )}

                        {/* Delete options */}
                        <div
                          style={{
                            borderTop: "1px solid var(--bg-border)",
                            margin: "4px 0",
                            paddingTop: 4,
                          }}
                        >
                          <button
                            onClick={() => deleteMessage(msg._id)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              width: "100%",
                              padding: "9px 12px",
                              background: "none",
                              border: "none",
                              borderRadius: 8,
                              cursor: "pointer",
                              color: "var(--text-secondary)",
                              fontSize: "13px",
                              textAlign: "left",
                              transition: "background 0.2s",
                            }}
                            onMouseEnter={(e) =>
                              (e.target.style.background = "var(--bg-surface)")
                            }
                            onMouseLeave={(e) =>
                              (e.target.style.background = "none")
                            }
                          >
                            🗑️ Delete for me
                          </button>

                          {isOwn && (
                            <button
                              onClick={() => deleteForEveryone(msg._id)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                width: "100%",
                                padding: "9px 12px",
                                background: "none",
                                border: "none",
                                borderRadius: 8,
                                cursor: "pointer",
                                color: "var(--danger)",
                                fontSize: "13px",
                                textAlign: "left",
                                transition: "background 0.2s",
                              }}
                              onMouseEnter={(e) =>
                                (e.target.style.background =
                                  "rgba(239,68,68,0.1)")
                              }
                              onMouseLeave={(e) =>
                                (e.target.style.background = "none")
                              }
                            >
                              🗑️ Delete for everyone
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {otherTyping && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 4,
            }}
          >
            <img
              src={
                otherUser?.profilePicture?.url ||
                `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`
              }
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                objectFit: "cover",
              }}
              alt=""
            />
            <div
              style={{
                background: "var(--bg-elevated)",
                borderRadius: "18px 18px 18px 4px",
                padding: "10px 16px",
                display: "flex",
                gap: 4,
                alignItems: "center",
              }}
            >
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{
                    width: 8,
                    height: 8,
                    background: "var(--text-faint)",
                    borderRadius: "50%",
                    animation: "bounce 1.2s infinite",
                    animationDelay: `${i * 0.2}s`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Media preview bar */}
      {(mediaPreview || recordedBlob) && (
        <div
          style={{
            padding: "8px 16px",
            background: "var(--bg-surface)",
            borderTop: "1px solid var(--bg-elevated)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          {recordedBlob ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flex: 1,
              }}
            >
              <span style={{ fontSize: 20 }}></span>
              <audio
                controls
                src={URL.createObjectURL(recordedBlob)}
                style={{ height: 32, flex: 1, accentColor: "var(--accent)" }}
              />
              <span style={{ fontSize: "12px", color: "var(--text-faint)" }}>
                Voice note
              </span>
            </div>
          ) : mediaPreview?.type === "image" ? (
            <img
              src={mediaPreview.url}
              style={{
                height: 64,
                borderRadius: 10,
                objectFit: "cover",
                maxWidth: 120,
              }}
              alt=""
            />
          ) : mediaPreview?.type === "video" ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flex: 1,
              }}
            >
              <span style={{ fontSize: 20 }}></span>
              <video
                src={mediaPreview.url}
                style={{ height: 56, borderRadius: 10, maxWidth: 160 }}
              />
              <span
                style={{
                  fontSize: "12px",
                  color: "var(--text-faint)",
                  flex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {mediaPreview.name}
              </span>
            </div>
          ) : mediaPreview?.type === "audio" ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flex: 1,
              }}
            >
              <span style={{ fontSize: 20 }}></span>
              <audio
                controls
                src={mediaPreview.url}
                style={{ height: 32, flex: 1, accentColor: "var(--accent)" }}
              />
              <span style={{ fontSize: "12px", color: "var(--text-faint)" }}>
                {mediaPreview.name}
              </span>
            </div>
          ) : (
            <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>
              {" "}
              {mediaPreview?.name}
            </span>
          )}
          <button
            onClick={() => {
              setMediaFile(null);
              setMediaPreview(null);
              setRecordedBlob(null);
            }}
            style={{
              marginLeft: "auto",
              flexShrink: 0,
              background: "rgba(239,68,68,0.15)",
              border: "none",
              color: "var(--danger)",
              cursor: "pointer",
              fontSize: 16,
              width: 30,
              height: 30,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          ></button>
        </div>
      )}

      {/* Input bar */}
      <footer
        style={{
          padding: "10px 12px",
          background: "var(--bg-surface)",
          borderTop: "1px solid var(--bg-elevated)",
        }}
      >
        {/* Edit mode preview bar */}
        {editingId && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              background: "rgba(255,193,7,0.1)",
              borderLeft: "3px solid var(--online)",
              borderRadius: 8,
              marginBottom: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--online)",
                  margin: "0 0 4px 0",
                }}
              >
                ✏️ Editing message
              </p>
              <p
                style={{
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                  margin: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {editText}
              </p>
            </div>
            <button
              onClick={() => {
                setEditingId(null);
                setEditText("");
              }}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-faint)",
                cursor: "pointer",
                fontSize: 18,
                padding: 0,
              }}
              title="Cancel edit"
            >
              ✕
            </button>
          </div>
        )}

        {/* Reply preview bar */}
        {replyingTo && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              background: "rgba(100,150,255,0.1)",
              borderLeft: "3px solid var(--accent)",
              borderRadius: 8,
              marginBottom: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--accent)",
                  margin: "0 0 4px 0",
                }}
              >
                Replying to {replyingTo.sender?.username || "user"}
              </p>
              <p
                style={{
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                  margin: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {replyingTo.content || `📎 ${replyingTo.type}`}
              </p>
            </div>
            <button
              onClick={() => setReplyingTo(null)}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-faint)",
                cursor: "pointer",
                fontSize: 18,
                padding: 0,
              }}
              title="Cancel reply"
            >
              ✕
            </button>
          </div>
        )}

        <div
          className="chat-compose-shell"
          style={{ display: "flex", alignItems: "center", gap: 8 }}
        >
          <button
            onClick={() => fileInput.current?.click()}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-faint)",
              cursor: "pointer",
              padding: 8,
              flexShrink: 0,
            }}
            title="Attach file"
          >
            <svg
              width="20"
              height="20"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
              />
            </svg>
          </button>
          <input
            ref={fileInput}
            type="file"
            style={{ display: "none" }}
            accept="image/*,video/*,audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm,.mp4,.mov"
            onChange={handleFileSelect}
          />

          <div style={{ flex: 1, position: "relative" }}>
            <input
              className="chat-compose-input"
              type="text"
              value={editingId ? editText : text}
              onChange={(e) =>
                editingId
                  ? setEditText(e.target.value)
                  : handleTyping(e.target.value)
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  if (editingId) {
                    editMessage();
                  } else {
                    sendMessage();
                  }
                }
              }}
              placeholder={
                editingId ? " Edit message..." : " Send encrypted message..."
              }
            />
          </div>

          {/* Voice record button — hold to record */}
          <button
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onTouchStart={(e) => {
              e.preventDefault();
              startRecording();
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              stopRecording();
            }}
            title={
              isRecording
                ? "Recording… release to stop"
                : "Hold to record voice note"
            }
            style={{
              background: isRecording ? "#dc2626" : "none",
              border: "none",
              color: isRecording ? "#fff" : "var(--text-faint)",
              cursor: "pointer",
              padding: isRecording ? 8 : 8,
              borderRadius: isRecording ? "50%" : 0,
              flexShrink: 0,
              animation: isRecording ? "pulse 1s infinite" : "none",
            }}
          >
            <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5-3c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08C16.39 17.43 19 14.53 19 11h-2z" />
            </svg>
          </button>

          <button
            onClick={editingId ? editMessage : sendMessage}
            disabled={
              editingId
                ? !editText.trim()
                : sending || (!text.trim() && !mediaFile && !recordedBlob)
            }
            style={{
              background: editingId ? "var(--online)" : "var(--accent)",
              border: "none",
              color: "#fff",
              cursor: "pointer",
              padding: 10,
              borderRadius: "50%",
              width: 42,
              height: 42,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: sending || (editingId && !editText.trim()) ? 0.7 : 1,
            }}
            title={editingId ? "Save edit" : "Send message"}
          >
            {sending || (editingId && editText.trim()) ? (
              editingId ? (
                <svg
                  width="18"
                  height="18"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <span
                  style={{
                    width: 16,
                    height: 16,
                    border: "2px solid white",
                    borderTopColor: "transparent",
                    borderRadius: "50%",
                    animation: "spin 0.8s linear infinite",
                    display: "block",
                  }}
                />
              )
            ) : editingId ? (
              <svg
                width="18"
                height="18"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                />
              </svg>
            )}
          </button>
        </div>
      </footer>

      {/* Incoming call banner */}
      {incomingCall && !showCall && (
        <div
          style={{
            position: "fixed",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 200,
            background: "var(--bg-elevated)",
            border: "1px solid var(--accent)",
            borderRadius: 18,
            padding: "16px 24px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            minWidth: 300,
          }}
        >
          <img
            src={
              otherUser?.profilePicture?.url ||
              `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`
            }
            style={{
              width: 46,
              height: 46,
              borderRadius: "50%",
              objectFit: "cover",
              flexShrink: 0,
              border: "2px solid var(--accent)",
              animation: "pulse 1.5s ease-in-out infinite",
            }}
            alt=""
          />
          <div style={{ flex: 1 }}>
            <p
              style={{
                color: "var(--text-primary)",
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              {otherUser?.username}
            </p>
            <p style={{ color: "var(--accent-light)", fontSize: 13 }}>
              Incoming {incomingCall.callType} call...
            </p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              onClick={() => setIncomingCall(null)}
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                background: "rgba(239,68,68,0.15)",
                border: "none",
                color: "var(--danger)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Decline"
            >
              <svg
                width="18"
                height="18"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02L6.62 10.79z" />
              </svg>
            </button>
            <button
              onClick={() => {
                setShowCall(incomingCall.callType);
                setIncomingCall(null);
              }}
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                background: "var(--online)",
                border: "none",
                color: "#fff",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Accept"
            >
              <svg
                width="18"
                height="18"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02L6.62 10.79z" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {showCall && (
        <WebRTCCall
          callType={showCall}
          otherUser={otherUser}
          chatId={chatId}
          socket={socket}
          onEnd={() => {
            setShowCall(null);
            setIncomingCall(null);
          }}
          incomingOffer={incomingCall?.offer || null}
        />
      )}
      {showReport && otherUser && (
        <ReportModal user={otherUser} onClose={() => setShowReport(false)} />
      )}

      <style>{`
        @keyframes spin   { to { transform: rotate(360deg); } }
        @keyframes bounce { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes pulse  { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
      `}</style>
    </div>
  );
}
