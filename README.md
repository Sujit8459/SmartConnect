# 🌐 SmartConnect — Production-Grade MERN Real-Time Chat Platform

A full-scale, production-ready MERN real-time communication platform with private one-to-one chats and an anonymous community system.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Cloudinary account (for media uploads)

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your actual values
npm run dev
```

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

App runs at: **http://localhost:5173**
API runs at: **http://localhost:5001**

---

## ⚙️ Environment Variables (backend/.env)

```env
PORT=5000
NODE_ENV=development

# MongoDB (local or Atlas URI)
MONGO_URI=mongodb://localhost:27017/mern-chat

# JWT - use long random strings (32+ chars each)
JWT_ACCESS_SECRET=change_this_to_a_long_random_secret_key
JWT_REFRESH_SECRET=change_this_to_another_long_random_secret
JWT_ACCESS_EXPIRE=15m
JWT_REFRESH_EXPIRE=7d

# Cloudinary (create free account at cloudinary.com)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Frontend URL
CLIENT_URL=http://localhost:5173

# Cookie security (set true in production with HTTPS)
COOKIE_SECURE=false
```

---

## 📁 Project Structure

```
mern-chat/
├── backend/
│   ├── config/
│   │   ├── db.js              # MongoDB connection
│   │   └── cloudinary.js      # Cloudinary + multer config
│   ├── controllers/
│   │   ├── authController.js  # Signup, signin, refresh, signout
│   │   ├── userController.js  # Discover, profile, privacy
│   │   ├── chatController.js  # Chat management
│   │   ├── messageController.js  # Messages CRUD
│   │   ├── requestController.js  # Chat requests
│   │   ├── blockController.js    # Block/unblock
│   │   └── communityController.js  # Communities full management
│   ├── middleware/
│   │   ├── auth.js            # JWT protect + socket auth
│   │   ├── errorHandler.js    # Centralized error handling
│   │   └── rateLimiter.js     # Rate limiters
│   ├── models/
│   │   ├── User.js            # User schema with Indian states, age validation
│   │   ├── Message.js         # Messages with soft delete, ephemeral
│   │   ├── Chat.js            # One-to-one chats with health score
│   │   ├── ChatRequest.js     # Request management
│   │   ├── Block.js           # Block relationships
│   │   ├── Community.js       # Community with themes, tags
│   │   ├── CommunityMember.js # Membership with anonymous aliases
│   │   ├── CommunityJoinRequest.js
│   │   ├── CommunityMessage.js  # Anonymous community messages
│   │   └── AuditLog.js        # Admin action logs
│   ├── routes/
│   │   ├── auth.js, user.js, chat.js, message.js
│   │   ├── request.js, block.js, community.js, upload.js
│   ├── socket/
│   │   └── index.js           # Socket.io events (fully documented)
│   └── server.js              # Express + Socket.io entry
│
└── frontend/
    └── src/
        ├── components/
        │   ├── layout/MainLayout.jsx  # Sidebar navigation
        │   ├── chat/WebRTCCall.jsx    # Audio/video calls
        │   └── community/CreateCommunityModal.jsx
        ├── context/
        │   ├── AuthContext.jsx   # Auth state + token management
        │   └── SocketContext.jsx # Socket state + online users
        ├── pages/
        │   ├── SignInPage.jsx    # Login with HttpOnly cookies
        │   ├── SignUpPage.jsx    # Multi-step signup (3 steps)
        │   ├── ChatsPage.jsx     # Chat list
        │   ├── ChatWindow.jsx    # Full chat with all features
        │   ├── RequestsPage.jsx  # Accept/reject requests
        │   ├── DiscoverPage.jsx  # Filter-based discovery
        │   ├── CommunityPage.jsx # Community list + search
        │   ├── CommunityChat.jsx # Anonymous group chat
        │   ├── ProfilePage.jsx   # Edit profile
        │   └── SettingsPage.jsx  # Privacy, blocks, sessions
        └── services/
            ├── api.js    # Axios with auto token refresh
            └── socket.js # Socket.io client with reconnect
```

---

## 🔌 Socket.io Events

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `join_room` | `chatId` | Join private chat room |
| `leave_room` | `chatId` | Leave private chat room |
| `typing_start` | `{chatId, toUserId}` | User started typing |
| `typing_stop` | `{chatId, toUserId}` | User stopped typing |
| `join_community` | `communityId` | Join community socket room |
| `community_message` | `{communityId, content, type, ...}` | Send community message |
| `webrtc_offer` | `{toUserId, offer, chatId}` | Initiate WebRTC call |
| `webrtc_answer` | `{toUserId, answer, chatId}` | Answer WebRTC call |
| `webrtc_ice_candidate` | `{toUserId, candidate}` | ICE candidate exchange |
| `webrtc_hangup` | `{toUserId, chatId}` | End call |

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `new_message` | `{chatId, message}` | New private message |
| `typing` | `{chatId, userId, isTyping}` | Typing indicator |
| `user_online` | `{userId}` | User came online |
| `user_offline` | `{userId, lastSeen}` | User went offline |
| `chat_request_received` | `{request, sender}` | Incoming chat request |
| `chat_request_responded` | `{requestId, status, chat}` | Request response |
| `blocked_by` | `{userId}` | You were blocked |
| `new_community_message` | `{communityId, message}` | New community message |
| `messages_seen` | `{chatId, userId}` | Messages marked seen |
| `message_deleted` | `{messageId, userId}` | Message soft-deleted |
| `webrtc_offer/answer/ice_candidate/hangup` | WebRTC data | Call signaling |

---

## 🛡️ Security Features

- **JWT Access + Refresh tokens** with rotation
- **HttpOnly cookies** for token storage
- **bcrypt** password hashing (cost 12)
- **Helmet** security headers
- **CORS** hardening
- **express-mongo-sanitize** (NoSQL injection prevention)
- **Rate limiting** on auth (10/15min), messages (30/min), uploads
- **Input validation** at API level (not just frontend)
- **Block enforcement** at API + socket level

---

## 🧠 Advanced Features

| Feature | Implementation |
|---------|---------------|
| Soft-delete messages | `deletedFor[]` array per user |
| Ephemeral messages | MongoDB TTL index via `expiresAt` |
| Conversation health | Balance ratio score (0-100) |
| Smart rate limiting | Per-user rate limiters |
| Device-aware sessions | `refreshTokens[]` with device info |
| Admin audit logs | `AuditLog` collection |
| Fail-safe socket | Auto-reconnect + room rejoin |
| Anonymous community | Auto-generated aliases |

---

## 📋 API Routes Reference

### Auth (`/api/auth`)
- `POST /signup` — Create account (multipart with profile picture)
- `POST /signin` — Login
- `POST /refresh` — Refresh access token
- `POST /signout` — Logout current session
- `POST /signout-all` — Logout all devices
- `GET /me` — Get current user

### Users (`/api/users`)
- `GET /discover` — Filter-based discovery
- `GET /sessions` — Active device sessions
- `GET /:id` — Get user profile
- `PUT /profile` — Update profile
- `PUT /privacy` — Update privacy settings

### Chats (`/api/chats`)
- `GET /` — Get all chats
- `GET /:chatId` — Get chat details
- `GET /:chatId/health` — Conversation health score

### Messages (`/api/messages`)
- `GET /:chatId` — Paginated messages
- `POST /:chatId` — Send message (supports media)
- `DELETE /:messageId` — Soft delete
- `PUT /seen` — Mark as seen

### Requests (`/api/requests`)
- `GET /` — Sent + received requests
- `POST /send` — Send chat request
- `PUT /:id/respond` — Accept/reject request

### Blocks (`/api/blocks`)
- `GET /` — List blocked users
- `POST /:userId` — Block user
- `DELETE /:userId` — Unblock user

### Communities (`/api/communities`)
- `GET /search` — Search with filters
- `GET /my` — User's communities
- `POST /` — Create community
- `GET /:id` — Community details
- `POST /:id/join` — Join/request join
- `POST /:id/leave` — Leave community
- `GET /:id/members` — List members
- `GET /:id/messages` — Paginated messages
- `GET /:id/join-requests` — Pending requests (admin)
- `PUT /:id/requests/:requestId` — Accept/reject join
- `PUT /:id/members/:userId/action` — Admin actions
- `GET /:id/audit-logs` — Moderation logs (admin)

---

## 🚀 Production Deployment

1. Set `NODE_ENV=production`
2. Set `COOKIE_SECURE=true` (HTTPS required)
3. Use MongoDB Atlas for database
4. Configure Cloudinary production account
5. Use strong JWT secrets (64+ char random strings)
6. Add a reverse proxy (nginx) in front
7. Consider Redis for session management at scale

---

*Built with ❤️ — ConnectSphere MERN Chat Platform*
#   S m a r t C o n n e c t 
 
 
