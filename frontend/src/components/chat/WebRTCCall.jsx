import { useEffect, useRef, useState } from 'react';
import SimplePeer from 'simple-peer';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  ...(import.meta.env.VITE_TURN_URL ? [{
    urls:       import.meta.env.VITE_TURN_URL,
    username:   import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  }] : []),
];

/**
 * WebRTCCall
 * Props:
 *   callType    — 'audio' | 'video'
 *   otherUser   — { _id, username, profilePicture }
 *   chatId      — string
 *   socket      — socket.io socket
 *   onEnd       — called when call ends
 *   incomingOffer — if set, this side is the receiver (initiator: false)
 */
export default function WebRTCCall({ callType, otherUser, chatId, socket, onEnd, incomingOffer }) {
  const [status,      setStatus]      = useState(incomingOffer ? 'receiving' : 'calling');
  const localVideoRef  = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef        = useRef(null);
  const localStreamRef = useRef(null);

  useEffect(() => {
    let peer;

    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: callType === 'video',
          audio: true,
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const isInitiator = !incomingOffer;

        peer = new SimplePeer({
          initiator: isInitiator,
          trickle:   true,
          stream,
          config: { iceServers: ICE_SERVERS },
        });

        peer.on('signal', (signalData) => {
          if (isInitiator) {
            // Caller sends offer
            socket.emit('webrtc_offer', { toUserId: otherUser._id, offer: signalData, chatId, callType });
          } else {
            // Receiver sends answer
            socket.emit('webrtc_answer', { toUserId: otherUser._id, answer: signalData, chatId });
          }
        });

        peer.on('stream', (remoteStream) => {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
          setStatus('connected');
        });

        peer.on('error', () => handleEnd(false));
        peer.on('close', () => handleEnd(false));

        peerRef.current = peer;

        // If receiver — signal the incoming offer immediately
        if (!isInitiator && incomingOffer) {
          peer.signal(incomingOffer);
        }

        // Listen for the other side's signals
        const onAnswer = ({ answer }) => {
          try { peer.signal(answer); } catch {}
        };
        const onIce = ({ candidate }) => {
          try { peer.signal(candidate); } catch {}
        };
        const onHangup = () => handleEnd(false);

        socket.on('webrtc_answer',        onAnswer);
        socket.on('webrtc_ice_candidate', onIce);
        socket.on('webrtc_hangup',        onHangup);

        // Cleanup
        return () => {
          socket.off('webrtc_answer',        onAnswer);
          socket.off('webrtc_ice_candidate', onIce);
          socket.off('webrtc_hangup',        onHangup);
        };
      } catch (err) {
        console.error('WebRTC error:', err);
        onEnd();
      }
    };

    const cleanup = init();

    return () => {
      cleanup?.then?.(fn => fn?.());
      peer?.destroy();
      localStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const handleEnd = (notify = true) => {
    peerRef.current?.destroy();
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    if (notify) {
      socket.emit('webrtc_hangup', { toUserId: otherUser._id, chatId });
    }
    setStatus('ended');
    setTimeout(onEnd, 400);
  };

  const avatar = otherUser?.profilePicture?.url
    || `https://api.dicebear.com/7.x/thumbs/svg?seed=${otherUser?.username}`;

  const statusLabel = { calling:'Calling...', receiving:'Incoming call...', connected:'Connected', ended:'Call ended' }[status] || '';

  return (
    <div style={{ position:'fixed', inset:0, zIndex:50, background:'rgba(0,0,0,0.97)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:24 }}>

      {/* Video call layout */}
      {callType === 'video' && (
        <div style={{ position:'relative', width:'100%', maxWidth:640, aspectRatio:'16/9', borderRadius:20, overflow:'hidden', background:'#0f172a' }}>
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
          {status !== 'connected' && (
            <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:12 }}>
              <img src={avatar} style={{ width:96, height:96, borderRadius:'50%', objectFit:'cover', border:'3px solid var(--accent)', animation:'pulse 2s ease-in-out infinite' }} alt="" />
              <p style={{ color:'#fff', fontSize:20, fontWeight:600 }}>{otherUser?.username}</p>
              <p style={{ color:'#94a3b8' }}>{statusLabel}</p>
            </div>
          )}
          <video ref={localVideoRef} autoPlay playsInline muted style={{ position:'absolute', bottom:16, right:16, width:128, height:96, borderRadius:14, objectFit:'cover', border:'2px solid var(--accent)' }} />
        </div>
      )}

      {/* Audio call layout */}
      {callType === 'audio' && (
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:20 }}>
          <img src={avatar} style={{ width:128, height:128, borderRadius:'50%', objectFit:'cover', border:'3px solid var(--accent)', animation: status !== 'connected' ? 'pulse 2s ease-in-out infinite' : 'none' }} alt="" />
          <div style={{ textAlign:'center' }}>
            <p style={{ color:'#fff', fontSize:24, fontWeight:600 }}>{otherUser?.username}</p>
            <p style={{ color:'#94a3b8', marginTop:4 }}>{statusLabel}</p>
          </div>
          <audio ref={remoteVideoRef} autoPlay />
        </div>
      )}

      {/* Controls */}
      <div style={{ display:'flex', gap:16 }}>
        <button
          onClick={() => handleEnd(true)}
          style={{ width:64, height:64, borderRadius:'50%', background:'#ef4444', border:'none', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer' }}
          aria-label="End call"
        >
          <svg width="28" height="28" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02L6.62 10.79z" style={{ transform:'rotate(135deg)', transformOrigin:'center' }}/>
          </svg>
        </button>
      </div>

      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.6}}`}</style>
    </div>
  );
}
