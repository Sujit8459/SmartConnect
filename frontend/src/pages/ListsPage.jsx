import { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Users,
  X,
  Clock,
  CalendarClock,
  Lock,
} from "lucide-react";
import api from "../services/api";
import toast from "react-hot-toast";
import { confirmAction } from "../utils/uiDialogs";

const LIST_COLORS = [
  "#7c3aed","#ec4899","#22d3ee","#4ade80",
  "#fb923c","#f87171","#a78bfa","#fbbf24",
];
const LIST_EMOJIS = ["", "", "", "", "", "", "", "", "", "", "", ""];

// ── Custom PIN Confirmation Dialog ─────────────────────────────────────────
function PinDialog({ title, message, onConfirm, onCancel }) {
  const [pin, setPin]       = useState('');
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (pin.length < 4) { setError('Enter at least 4 digits'); return; }
    setLoading(true);
    try {
      const { data } = await api.post('/lists/dnd/pin/verify', { pin });
      if (!data.valid) { setError('Incorrect PIN'); setPin(''); return; }
      onConfirm();
    } catch {
      setError('Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 500,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.75)',
    }}>
      <div style={{
        width: '90vw', maxWidth: 360,
        background: 'var(--bg-surface)',
        border: '1px solid var(--bg-elevated)',
        borderRadius: 20, padding: 24,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
      }}>
        {/* Icon */}
        <div style={{
          width: 52, height: 52, borderRadius: 16,
          background: 'rgba(239,68,68,0.12)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Lock size={22} color="var(--danger)" />
        </div>

        {/* Text */}
        <div style={{ textAlign: 'center' }}>
          <p style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)', marginBottom: 4 }}>
            {title}
          </p>
          <p style={{ fontSize: 13, color: 'var(--text-faint)', lineHeight: 1.5 }}>
            {message}
          </p>
        </div>

        {/* PIN dots */}
        <div style={{ display: 'flex', gap: 10 }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{
              width: 12, height: 12, borderRadius: '50%',
              background: pin.length > i ? 'var(--danger)' : 'var(--bg-border)',
              transition: 'background 0.15s',
            }} />
          ))}
        </div>

        {/* PIN input */}
        <input
          type="password"
          inputMode="numeric"
          maxLength={8}
          value={pin}
          onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="Enter PIN"
          autoFocus
          style={{
            width: '100%', textAlign: 'center',
            letterSpacing: 8, fontSize: 20,
            padding: '10px 16px',
            background: 'var(--input-bg)',
            border: `1px solid ${error ? 'var(--danger)' : 'var(--input-border)'}`,
            borderRadius: 12,
            color: 'var(--text-primary)',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
        {error && (
          <p style={{ fontSize: 12, color: 'var(--danger)', marginTop: -8 }}>{error}</p>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: 10, width: '100%' }}>
          <button
            onClick={onCancel}
            style={{
              flex: 1, padding: '10px', borderRadius: 12,
              border: 'none', background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 500,
            }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={loading || pin.length < 4}
            style={{
              flex: 1, padding: '10px', borderRadius: 12,
              border: 'none', background: 'rgba(239,68,68,0.85)',
              color: '#fff', cursor: 'pointer', fontWeight: 700,
              opacity: pin.length < 4 ? 0.5 : 1,
            }}
          >
            {loading ? 'Verifying...' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── DND Modal ───────────────────────────────────────────────────────────────
function DNDModal({ lists, onClose, onSaved }) {
  const [targetType, setTargetType] = useState("all");
  const [targetId, setTargetId]     = useState("");
  const [mode, setMode]             = useState("schedule");
  const [schedStart, setSchedStart] = useState("22:00");
  const [schedEnd, setSchedEnd]     = useState("08:00");
  const [manualHrs, setManualHrs]   = useState(1);
  const [saving, setSaving]         = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        targetType,
        targetId: targetType === "all" ? null : targetId || null,
        scheduleStart: mode === "schedule" ? schedStart : null,
        scheduleEnd:   mode === "schedule" ? schedEnd   : null,
        manualUntil:   mode === "manual"
          ? new Date(Date.now() + manualHrs * 3600000).toISOString()
          : null,
      };
      const { data } = await api.post("/lists/dnd/rules", payload);
      toast.success("DND rule created");
      onSaved(data.rule);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const iStyle = {
    width: "100%", background: "var(--input-bg)",
    border: "1px solid var(--input-border)", borderRadius: 10,
    padding: "8px 12px", color: "var(--text-primary)",
    fontSize: 14, outline: "none", boxSizing: "border-box",
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:300, display:"flex", alignItems:"center", justifyContent:"center", background:"rgba(0,0,0,0.7)" }}>
      <div style={{ width:"90vw", maxWidth:440, background:"var(--bg-surface)", border:"1px solid var(--bg-elevated)", borderRadius:20, padding:24 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <h2 style={{ color:"var(--text-primary)", fontSize:17, fontWeight:700, display:"flex", alignItems:"center", gap:8 }}>
            <CalendarClock size={18} color="var(--accent-light)" /> Add DND Rule
          </h2>
          <button onClick={onClose} style={{ background:"none", border:"none", color:"var(--text-faint)", cursor:"pointer" }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          <div>
            <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>Apply to</label>
            <select value={targetType} onChange={e => setTargetType(e.target.value)} style={iStyle}>
              <option value="all">Entire app</option>
              <option value="list">A specific list</option>
            </select>
          </div>
          {targetType === "list" && (
            <div>
              <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>Choose list</label>
              <select value={targetId} onChange={e => setTargetId(e.target.value)} style={iStyle}>
                <option value="">— select —</option>
                {lists.map(l => <option key={l._id} value={l._id}>{l.emoji} {l.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>Mode</label>
            <div style={{ display:"flex", gap:8 }}>
              {[["schedule","Daily schedule"],["manual","Manual duration"]].map(([v, lbl]) => (
                <button key={v} onClick={() => setMode(v)} style={{
                  flex:1, padding:"8px 0", borderRadius:10,
                  border:`1px solid ${mode===v ? "var(--accent)" : "var(--bg-border)"}`,
                  background: mode===v ? "var(--accent-dim)" : "var(--bg-elevated)",
                  color: mode===v ? "var(--accent-light)" : "var(--text-faint)",
                  cursor:"pointer", fontSize:12, fontWeight:600,
                }}>{lbl}</button>
              ))}
            </div>
          </div>
          {mode === "schedule" ? (
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
              <div>
                <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>Start time</label>
                <input type="time" value={schedStart} onChange={e => setSchedStart(e.target.value)} style={iStyle} />
              </div>
              <div>
                <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>End time</label>
                <input type="time" value={schedEnd} onChange={e => setSchedEnd(e.target.value)} style={iStyle} />
              </div>
            </div>
          ) : (
            <div>
              <label style={{ display:"block", fontSize:12, color:"var(--text-faint)", marginBottom:5 }}>Duration</label>
              <select value={manualHrs} onChange={e => setManualHrs(Number(e.target.value))} style={iStyle}>
                {[1,2,4,8,12,24,48].map(h => (
                  <option key={h} value={h}>{h < 24 ? `${h} hour${h>1?"s":""}` : `${h/24} day${h>24?"s":""}`}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div style={{ display:"flex", gap:10, marginTop:20 }}>
          <button onClick={onClose} style={{ flex:1, padding:"10px", borderRadius:10, border:"none", background:"var(--bg-elevated)", color:"var(--text-secondary)", cursor:"pointer" }}>
            Cancel
          </button>
          <button onClick={save} disabled={saving || (targetType==="list" && !targetId)} style={{
            flex:1, padding:"10px", borderRadius:10, border:"none",
            background:"var(--accent)", color:"#fff", fontWeight:700, cursor:"pointer",
            opacity: saving || (targetType==="list" && !targetId) ? 0.5 : 1,
          }}>
            {saving ? "Saving..." : "Create Rule"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Manage List Modal ───────────────────────────────────────────────────────
function ManageListModal({ list, onClose, onUpdated }) {
  const [chats, setChats]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [processing, setProcessing] = useState(false);
  const [currentList, setCurrentList] = useState(list);

  useEffect(() => {
    let mounted = true;
    api.get("/chats")
      .then(({ data }) => { if (mounted) setChats(data.chats || []); })
      .catch(() => toast.error("Failed to load chats"))
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const memberIds = (currentList.members || []).map(m => m.refId?.toString());

  const toggleMember = async (userId) => {
    const isAdding = !memberIds.includes(userId);
    setProcessing(true);
    try {
      if (isAdding) {
        await api.post(`/lists/${currentList._id}/members`, { refType:"user", refId: userId });
      } else {
        await api.delete(`/lists/${currentList._id}/members/${userId}`);
      }
      const { data } = await api.get("/lists");
      const updated = data.lists.find(l => l._id === currentList._id);
      setCurrentList(updated);
      toast.success(isAdding ? "Chat added to list" : "Chat removed from list");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update list");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:400, display:"flex", alignItems:"center", justifyContent:"center", background:"rgba(0,0,0,0.7)" }}>
      <div style={{ width:"90vw", maxWidth:560, background:"var(--bg-surface)", border:"1px solid var(--bg-elevated)", borderRadius:18, padding:16, maxHeight:"80vh", overflow:"auto" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
          <h3 style={{ margin:0, color:"var(--text-primary)", fontSize:16, fontWeight:700 }}>
            Manage list: {currentList.name}
          </h3>
          <button onClick={onClose} style={{ background:"none", border:"none", color:"var(--text-faint)", cursor:"pointer" }}>
            <X size={18} />
          </button>
        </div>
        <p style={{ color:"var(--text-faint)", fontSize:13 }}>Toggle chats to add or remove them from this list.</p>
        {loading ? (
          <div style={{ padding:20, textAlign:"center", color:"var(--text-faint)" }}>Loading chats…</div>
        ) : (
          <div style={{ display:"grid", gap:8, marginTop:8 }}>
            {chats.map(chat => {
              const u = chat.otherUser;
              if (!u) return null;
              const id = u._id?.toString();
              const checked = memberIds.includes(id);
              return (
                <label key={chat._id} style={{ display:"flex", alignItems:"center", gap:10, padding:8, borderRadius:10, background:"var(--bg-elevated)" }}>
                  <input type="checkbox" checked={checked} onChange={() => toggleMember(id)} disabled={processing} />
                  <img src={u.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${u.username}`}
                    alt={u.username} style={{ width:36, height:36, borderRadius:8, objectFit:"cover" }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, color:"var(--text-primary)" }}>{u.username}</div>
                    <div style={{ fontSize:12, color:"var(--text-faint)" }}>
                      {chat.lastMessage ? (chat.lastMessage.type==="text" ? chat.lastMessage.content : chat.lastMessage.type) : "No messages"}
                    </div>
                  </div>
                  {checked && <span style={{ fontSize:12, color:"var(--accent-light)" }}>Member</span>}
                </label>
              );
            })}
          </div>
        )}
        <div style={{ display:"flex", justifyContent:"flex-end", marginTop:12 }}>
          <button onClick={() => { onUpdated(currentList); onClose(); }}
            style={{ padding:"8px 12px", borderRadius:10, border:"none", background:"var(--bg-border)", color:"var(--text-secondary)", cursor:"pointer" }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────
export default function ListsPage() {
  const [lists, setLists]       = useState([]);
  const [dndRules, setDndRules] = useState([]);
  const [tab, setTab]           = useState("lists");
  const [showCreate, setShowCreate] = useState(false);
  const [showDND, setShowDND]   = useState(false);
  const [manageList, setManageList] = useState(null);
  const [newName, setNewName]   = useState("");
  const [newEmoji, setNewEmoji] = useState("");
  const [newColor, setNewColor] = useState("#7c3aed");
  const [saving, setSaving]     = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinMode, setPinMode]   = useState("");
  const [hasPin, setHasPin]     = useState(false);

  // PIN dialog state
  const [pinDialog, setPinDialog] = useState(null); // { title, message, onConfirm }

  const load = async () => {
    try {
      const [lr, dr, pr] = await Promise.all([
        api.get("/lists"),
        api.get("/lists/dnd/rules"),
        api.get("/lists/dnd/pin/status"),
      ]);
      setLists(lr.data.lists);
      setDndRules(dr.data.rules);
      setHasPin(pr.data.hasPin);
    } catch {}
  };

  useEffect(() => { load(); }, []);

  // ── Helper: show PIN dialog and return promise ───────────────────────────
  const requirePin = (title, message) =>
    new Promise(resolve => {
      setPinDialog({
        title,
        message,
        onConfirm: () => { setPinDialog(null); resolve(true);  },
        onCancel:  () => { setPinDialog(null); resolve(false); },
      });
    });

  // ── Create list ──────────────────────────────────────────────────────────
  const createList = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const { data } = await api.post("/lists", { name: newName, emoji: newEmoji, color: newColor });
      setLists(p => [...p, data.list]);
      setNewName("");
      setShowCreate(false);
      toast.success("List created");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  // ── Delete list ──────────────────────────────────────────────────────────
  const deleteList = async (id) => {
    const ok = await confirmAction({
      title: "Delete this list?",
      message: "DND rules linked to this list will also be removed.",
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;

    // Check if this list has a linked DND rule AND PIN is set
    const linkedRule = dndRules.find(r =>
      r.targetId === id ||
      r.targetId?._id === id ||
      r.targetId?.toString() === id
    );

    if (linkedRule && hasPin) {
      const confirmed = await requirePin(
        'PIN required',
        'This list has an active DND rule. Enter your PIN to confirm deletion.'
      );
      if (!confirmed) return;
    }

    await api.delete(`/lists/${id}`);
    setLists(p => p.filter(l => l._id !== id));
    toast.success("List deleted");
  };

  // ── Delete DND rule ──────────────────────────────────────────────────────
  const deleteRule = async (id) => {
    if (hasPin) {
      const confirmed = await requirePin(
        'PIN required',
        'Enter your PIN to remove this DND rule.'
      );
      if (!confirmed) return;
    }
    await api.delete(`/lists/dnd/rules/${id}`);
    setDndRules(p => p.filter(r => r._id !== id));
    toast.success("Rule removed");
  };

  // ── Save PIN ─────────────────────────────────────────────────────────────
  const savePin = async () => {
    try {
      const val = pinMode === "remove" ? "" : pinInput;
      if (pinMode === "set" && val.length < 4) { toast.error("PIN must be at least 4 digits"); return; }
      await api.post("/lists/dnd/pin", { pin: val });
      setHasPin(val !== "");
      setPinMode("");
      setPinInput("");
      toast.success(val === "" ? "PIN removed" : "PIN saved");
    } catch {
      toast.error("Failed to save PIN");
    }
  };

  const iStyle = {
    width: "100%", background: "var(--input-bg)",
    border: "1px solid var(--input-border)", borderRadius: 10,
    padding: "8px 12px", color: "var(--text-primary)",
    fontSize: 14, outline: "none", boxSizing: "border-box",
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%", background:"var(--bg-base)" }}>

      {/* Header */}
      <div style={{ padding:"16px", background:"var(--bg-surface)", borderBottom:"1px solid var(--bg-elevated)" }}>
        <h1 style={{ fontSize:18, fontWeight:700, color:"var(--text-primary)", marginBottom:12 }}>Lists & DND</h1>
        <div style={{ display:"flex", gap:0, background:"var(--bg-elevated)", borderRadius:12, padding:3 }}>
          {[["lists","Contact Lists"],["dnd","Do Not Disturb"]].map(([k, lbl]) => (
            <button key={k} onClick={() => setTab(k)} style={{
              flex:1, padding:"7px 0", borderRadius:9, border:"none", cursor:"pointer",
              fontSize:13, fontWeight:600,
              background: tab===k ? "var(--bg-surface)" : "transparent",
              color: tab===k ? "var(--text-primary)" : "var(--text-faint)",
              transition:"all 0.2s",
              boxShadow: tab===k ? "0 1px 4px rgba(0,0,0,0.2)" : "none",
            }}>{lbl}</button>
          ))}
        </div>
      </div>

      <div style={{ flex:1, overflowY:"auto", padding:16 }}>

        {/* ── LISTS TAB ── */}
        {tab === "lists" && (
          <>
            <button onClick={() => setShowCreate(p => !p)} style={{
              display:"flex", alignItems:"center", gap:8, width:"100%",
              padding:"12px 16px", borderRadius:14, border:"1px dashed var(--bg-border)",
              background:"transparent", color:"var(--accent-light)",
              cursor:"pointer", fontSize:14, fontWeight:600, marginBottom:16,
            }}>
              <Plus size={18} /> Create New List
            </button>

            {showCreate && (
              <div style={{ background:"var(--bg-elevated)", border:"1px solid var(--bg-border)", borderRadius:16, padding:16, marginBottom:16 }}>
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  placeholder="List name (e.g. Close Friends)"
                  onKeyDown={e => e.key === "Enter" && createList()}
                  style={{ ...iStyle, marginBottom:12 }} autoFocus />
                <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap" }}>
                  {LIST_EMOJIS.map(e => (
                    <button key={e} onClick={() => setNewEmoji(e)} style={{
                      width:34, height:34, borderRadius:8,
                      border:`2px solid ${newEmoji===e ? "var(--accent)" : "transparent"}`,
                      background: newEmoji===e ? "var(--accent-dim)" : "var(--bg-border)",
                      cursor:"pointer", fontSize:16,
                    }}>{e}</button>
                  ))}
                </div>
                <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
                  {LIST_COLORS.map(clr => (
                    <button key={clr} onClick={() => setNewColor(clr)} style={{
                      width:26, height:26, borderRadius:"50%", background:clr,
                      border:`3px solid ${newColor===clr ? "var(--text-primary)" : "transparent"}`,
                      cursor:"pointer",
                    }} />
                  ))}
                </div>
                <div style={{ display:"flex", gap:8 }}>
                  <button onClick={() => setShowCreate(false)} style={{ flex:1, padding:"8px", borderRadius:10, border:"none", background:"var(--bg-border)", color:"var(--text-secondary)", cursor:"pointer" }}>
                    Cancel
                  </button>
                  <button onClick={createList} disabled={saving || !newName.trim()} style={{
                    flex:1, padding:"8px", borderRadius:10, border:"none",
                    background:"var(--accent)", color:"#fff", fontWeight:700,
                    cursor:"pointer", opacity: !newName.trim() ? 0.5 : 1,
                  }}>
                    {saving ? "Creating..." : "Create"}
                  </button>
                </div>
              </div>
            )}

            {lists.length === 0 ? (
              <div style={{ textAlign:"center", padding:"32px 0", color:"var(--text-faint)" }}>
                <Users size={40} style={{ margin:"0 auto 12px", display:"block", opacity:0.4 }} />
                <p style={{ fontSize:14 }}>No lists yet</p>
                <p style={{ fontSize:12, marginTop:4 }}>Create a list to group your contacts</p>
              </div>
            ) : (
              lists.map(list => (
                <div key={list._id} style={{
                  display:"flex", alignItems:"center", gap:12,
                  padding:"12px 14px", background:"var(--bg-elevated)",
                  borderRadius:14, marginBottom:8, border:"1px solid var(--bg-border)",
                }}>
                  <div style={{
                    width:38, height:38, borderRadius:12,
                    background:`${list.color}20`, border:`1px solid ${list.color}40`,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    fontSize:18, flexShrink:0,
                  }}>{list.emoji}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <p style={{ fontWeight:600, color:"var(--text-primary)", fontSize:14 }}>{list.name}</p>
                    <p style={{ fontSize:12, color:"var(--text-faint)" }}>{list.members?.length || 0} members</p>
                  </div>
                  <div style={{ display:"flex", gap:8 }}>
                    <button onClick={() => setManageList(list)} style={{ background:"none", border:"none", color:"var(--text-faint)", cursor:"pointer", padding:6, borderRadius:8 }}>
                      Manage
                    </button>
                    <button onClick={() => deleteList(list._id)} style={{ background:"none", border:"none", color:"var(--text-faint)", cursor:"pointer", padding:6, borderRadius:8, display:"flex" }}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {/* ── DND TAB ── */}
        {tab === "dnd" && (
          <>
            <button onClick={() => setShowDND(true)} style={{
              display:"flex", alignItems:"center", gap:8, width:"100%",
              padding:"12px 16px", borderRadius:14, border:"1px dashed var(--bg-border)",
              background:"transparent", color:"var(--accent-light)",
              cursor:"pointer", fontSize:14, fontWeight:600, marginBottom:16,
            }}>
              <Plus size={18} /> Add DND Rule
            </button>

            {dndRules.length === 0 ? (
              <div style={{ textAlign:"center", padding:"32px 0", color:"var(--text-faint)" }}>
                <CalendarClock size={40} style={{ margin:"0 auto 12px", display:"block", opacity:0.4 }} />
                <p style={{ fontSize:14 }}>No DND rules yet</p>
                <p style={{ fontSize:12, marginTop:4 }}>Create a rule to hide chats automatically</p>
              </div>
            ) : (
              dndRules.map(rule => (
                <div key={rule._id} style={{
                  display:"flex", alignItems:"center", gap:12,
                  padding:"12px 14px", background:"var(--bg-elevated)",
                  borderRadius:14, marginBottom:8,
                  border:`1px solid ${rule.currentlyActive ? "var(--accent)" : "var(--bg-border)"}`,
                }}>
                  <div style={{
                    width:10, height:10, borderRadius:"50%", flexShrink:0,
                    background: rule.currentlyActive ? "var(--online)" : "var(--bg-subtle)",
                  }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <p style={{ fontWeight:600, color:"var(--text-primary)", fontSize:13 }}>
                      {rule.targetType === "all" ? "Entire app" : rule.targetType}
                      {rule.currentlyActive && (
                        <span style={{ marginLeft:8, fontSize:11, color:"var(--online)", fontWeight:500 }}> Active</span>
                      )}
                    </p>
                    <p style={{ fontSize:12, color:"var(--text-faint)" }}>
                      {rule.scheduleStart
                        ? `Daily ${rule.scheduleStart} – ${rule.scheduleEnd}`
                        : rule.manualUntil
                          ? `Until ${new Date(rule.manualUntil).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`
                          : ""}
                    </p>
                  </div>
                  <button onClick={() => deleteRule(rule._id)} style={{ background:"none", border:"none", color:"var(--text-faint)", cursor:"pointer", padding:6, borderRadius:8, display:"flex" }}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}

            {/* PIN section */}
            <div style={{ background:"var(--bg-elevated)", border:"1px solid var(--bg-border)", borderRadius:16, padding:16, marginTop:20 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: pinMode ? 14 : 0 }}>
                <div>
                  <p style={{ fontWeight:600, color:"var(--text-primary)", fontSize:14 }}>Hidden Area PIN</p>
                  <p style={{ fontSize:12, color:"var(--text-faint)", marginTop:2 }}>
                    {hasPin ? "PIN is set — required to access hidden chats" : "No PIN set — tap to unlock is enough"}
                  </p>
                </div>
                <button onClick={() => setPinMode(hasPin ? "remove" : "set")} style={{
                  padding:"6px 14px", borderRadius:10, border:"none",
                  background: hasPin ? "rgba(239,68,68,0.12)" : "var(--accent-dim)",
                  color: hasPin ? "var(--danger)" : "var(--accent-light)",
                  cursor:"pointer", fontSize:12, fontWeight:600,
                }}>
                  {hasPin ? "Remove PIN" : "Set PIN"}
                </button>
              </div>
              {pinMode === "set" && (
                <div style={{ display:"flex", gap:8, marginTop:8 }}>
                  <input type="password" inputMode="numeric" maxLength={8}
                    value={pinInput} onChange={e => setPinInput(e.target.value.replace(/\D/g,""))}
                    placeholder="Enter new PIN (min 4 digits)"
                    style={{ ...iStyle, flex:1 }} autoFocus />
                  <button onClick={savePin} style={{ padding:"8px 16px", borderRadius:10, border:"none", background:"var(--accent)", color:"#fff", fontWeight:700, cursor:"pointer" }}>
                    Save
                  </button>
                  <button onClick={() => { setPinMode(""); setPinInput(""); }} style={{ padding:"8px 12px", borderRadius:10, border:"none", background:"var(--bg-border)", color:"var(--text-secondary)", cursor:"pointer" }}>
                    ✕
                  </button>
                </div>
              )}
              {pinMode === "remove" && (
                <div style={{ display:"flex", gap:8, marginTop:8, alignItems:"center" }}>
                  <p style={{ fontSize:13, color:"var(--text-faint)", flex:1 }}>
                    This will remove PIN protection from the hidden area.
                  </p>
                  <button onClick={savePin} style={{ padding:"8px 14px", borderRadius:10, border:"none", background:"rgba(239,68,68,0.15)", color:"var(--danger)", fontWeight:700, cursor:"pointer", fontSize:13 }}>
                    Remove
                  </button>
                  <button onClick={() => setPinMode("")} style={{ padding:"8px 12px", borderRadius:10, border:"none", background:"var(--bg-border)", color:"var(--text-secondary)", cursor:"pointer" }}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {manageList && (
        <ManageListModal
          list={manageList}
          onClose={() => setManageList(null)}
          onUpdated={updated => {
            setLists(p => p.map(l => l._id === updated._id ? updated : l));
            setManageList(null);
          }}
        />
      )}
      {showDND && (
        <DNDModal
          lists={lists}
          onClose={() => setShowDND(false)}
          onSaved={r => setDndRules(p => [...p, r])}
        />
      )}

      {/* Custom PIN Dialog — replaces ugly browser prompt() */}
      {pinDialog && (
        <PinDialog
          title={pinDialog.title}
          message={pinDialog.message}
          onConfirm={pinDialog.onConfirm}
          onCancel={pinDialog.onCancel}
        />
      )}
    </div>
  );
}