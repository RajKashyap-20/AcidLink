import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "./lib/api.js";

const subjects = ["All Subjects", "Java", "JavaScript", "React", "DBMS", "Computer Networks", "Operating Systems", "Data Structures", "Other"];
const navItems = [
  ["Overview", "▦"], ["Explore Problems", "⌕"], ["My Posts", "▤"],
  ["My Solutions", "✎"], ["Private Chat", "▣"], ["Notifications", "♧"], ["Admin Panel", "⚙"]
];

function Avatar({ initials, small = false }) {
  return <span className={`avatar ${small ? "avatar-small" : ""}`}>{initials}</span>;
}

function getInitials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function relativeTime(value) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  if (!Number.isFinite(elapsed)) return "Recently";
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

function fromApiSolution(solution) {
  return {
    id: solution.id,
    author: solution.author?.name || "AcadLink student",
    authorId: solution.author?.id || "",
    initials: getInitials(solution.author?.name),
    text: solution.content,
    status: solution.status === "APPROVED" ? "Approved" : solution.status === "REJECTED" ? "Rejected" : "Waiting",
    time: relativeTime(solution.createdAt),
    createdAt: solution.createdAt,
  };
}

function fromApiProblem(problem, solutions = []) {
  return {
    id: problem.id,
    subject: problem.subject,
    title: problem.title,
    body: problem.description,
    imageUrl: problem.imageUrl,
    author: problem.author?.name || "AcadLink student",
    authorId: problem.author?.id || "",
    initials: getInitials(problem.author?.name),
    time: relativeTime(problem.createdAt),
    createdAt: problem.createdAt,
    likes: problem.reactionCount || 0,
    viewerReacted: Boolean(problem.viewerReacted),
    comments: solutions.length,
    status: problem.status === "CLOSED" ? "Closed" : "Open",
    solutions,
  };
}

async function loadProblemSolutions(problemId, signal) {
  const result = await apiRequest(`/api/problems/${encodeURIComponent(problemId)}/solutions`, { signal });
  return result.solutions.map(fromApiSolution);
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showStartup, setShowStartup] = useState(true);
  const [page, setPage] = useState("Overview");
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSubject, setFilterSubject] = useState("All Subjects");
  const [filterStatus, setFilterStatus] = useState("All");
  const [selectedPost, setSelectedPost] = useState(null);
  const [showComposer, setShowComposer] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState("Login");
  const [verificationToken, setVerificationToken] = useState(
    () => new URLSearchParams(window.location.search).get("verifyEmail") || "",
  );
  const [verificationStatus, setVerificationStatus] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [verificationSubmitting, setVerificationSubmitting] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeChat, setActiveChat] = useState("");
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [mySolutionRows, setMySolutionRows] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [feedRefresh, setFeedRefresh] = useState(0);
  const fileRef = useRef(null);

  useEffect(() => {
    let active = true;
    apiRequest("/api/auth/me")
      .then((result) => { if (active) setUser(result.user); })
      .catch((loadError) => {
        if (active && loadError.status !== 401) setError(loadError.message);
      })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchTerm(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (page !== "Overview" && page !== "Explore Problems") return undefined;
    const controller = new AbortController();
    async function loadPosts() {
      setPostsLoading(true);
      setError("");
      try {
        const parameters = new URLSearchParams({ page: "1" });
        if (page === "Explore Problems" && searchTerm) parameters.set("search", searchTerm);
        if (page === "Explore Problems" && filterSubject !== "All Subjects") {
          parameters.set("subject", filterSubject);
        }
        const result = await apiRequest(`/api/problems?${parameters.toString()}`, { signal: controller.signal });
        const records = await Promise.all(result.problems.map(async (problem) => {
          const solutions = await loadProblemSolutions(problem.id, controller.signal);
          return fromApiProblem(problem, solutions);
        }));
        setPosts(records);
      } catch (loadError) {
        if (loadError.name !== "AbortError") setError(loadError.message);
      } finally {
        if (!controller.signal.aborted) setPostsLoading(false);
      }
    }
    loadPosts();
    return () => controller.abort();
  }, [page, searchTerm, filterSubject, feedRefresh]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setConversations([]);
      setMySolutionRows([]);
      return;
    }
    const controller = new AbortController();
    async function loadPageData() {
      try {
        if (page === "Notifications") {
          const result = await apiRequest("/api/notifications", { signal: controller.signal });
          setNotifications(result.notifications.map((item) => ({
            id: item.id,
            text: item.message,
            time: relativeTime(item.createdAt),
            unread: !item.read,
          })));
        } else if (page === "Private Chat") {
          const result = await apiRequest("/api/conversations", { signal: controller.signal });
          setConversations(result.conversations);
          setActiveChat((current) => result.conversations.some((item) => item.id === current)
            ? current
            : result.conversations[0]?.id || "");
        } else if (page === "My Posts") {
          const result = await apiRequest("/api/profile/me", { signal: controller.signal });
          const records = await Promise.all(result.problems.map(async (problem) => {
            const solutions = await loadProblemSolutions(problem.id, controller.signal);
            return fromApiProblem({ ...problem, author: { id: user.id, name: user.name }, reactionCount: 0 }, solutions);
          }));
          setPosts((current) => [...records, ...current.filter((post) => post.authorId !== user.id)]);
        } else if (page === "My Solutions") {
          const result = await apiRequest("/api/solutions/mine", { signal: controller.signal });
          setMySolutionRows(result.solutions.map((solution) => ({
            ...fromApiSolution(solution),
            postTitle: solution.problemTitle,
            postId: solution.problemId,
          })));
        } else if (page === "Admin Panel" && user.role === "ADMIN") {
          const result = await apiRequest("/api/admin/stats", { signal: controller.signal });
          setAdminStats(result.stats);
        }
      } catch (loadError) {
        if (loadError.name !== "AbortError") setError(loadError.message);
      }
    }
    loadPageData();
    return () => controller.abort();
  }, [page, user]);

  useEffect(() => {
    if (!user || page !== "Private Chat" || !activeChat) {
      setMessages([]);
      return undefined;
    }
    const controller = new AbortController();
    let loading = false;
    async function loadMessages() {
      if (loading) return;
      loading = true;
      try {
        const result = await apiRequest(
          `/api/conversations/${encodeURIComponent(activeChat)}/messages`,
          { signal: controller.signal },
        );
        setMessages(result.messages.map((message) => ({
        id: message.id,
        from: message.senderId === user.id ? "You" : message.sender?.name || "Student",
        text: message.text,
        time: new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        })));
      } catch (loadError) {
        if (loadError.name !== "AbortError") setError(loadError.message);
      } finally {
        loading = false;
      }
    }
    loadMessages();
    const interval = window.setInterval(loadMessages, 5000);
    return () => {
      window.clearInterval(interval);
      controller.abort();
    };
  }, [activeChat, page, user]);

  const notify = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2600);
  };
  const filteredPosts = useMemo(() => posts.filter(p => {
    const matchesQuery = `${p.title} ${p.body} ${p.subject} ${p.author}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (filterSubject === "All Subjects" || p.subject === filterSubject) &&
      (filterStatus === "All" || p.status === filterStatus);
  }), [posts, query, filterSubject, filterStatus]);

  const requireLogin = () => {
    if (user) return true;
    setAuthMode("Login");
    setShowAuth(true);
    return false;
  };

  const addPost = async (data) => {
    if (!requireLogin()) return;
    let imageUrl = "";
    if (data.file) {
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(data.file.type) || data.file.size > 2 * 1024 * 1024) {
        throw new Error("Choose a JPEG, PNG, WebP, or GIF image smaller than 2 MB.");
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read the selected image."));
        reader.readAsDataURL(data.file);
      });
      const upload = await apiRequest("/api/uploads/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "problem", dataUrl }),
      });
      imageUrl = upload.imageUrl;
    }
    const result = await apiRequest("/api/problems", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: data.title, description: data.body, subject: data.subject, imageUrl }),
    });
    const post = fromApiProblem({ ...result.problem, reactionCount: 0 }, []);
    setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)]);
    setShowComposer(false);
    setPage("My Posts");
    notify("Your problem has been posted!");
  };

  const updateSolution = async (postId, solutionId, status) => {
    if (!requireLogin()) return;
    try {
      const result = await apiRequest(`/api/solutions/${encodeURIComponent(solutionId)}/decision`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status === "Approved" ? "APPROVED" : "REJECTED" }),
      });
      const updated = fromApiSolution(result.solution);
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, solutions: post.solutions.map((solution) => solution.id === solutionId ? updated : solution) }
        : post));
      notify(`Solution ${status.toLowerCase()}.`);
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  const addSolution = async (postId, text) => {
    if (!requireLogin()) return;
    try {
      const result = await apiRequest(`/api/problems/${encodeURIComponent(postId)}/solutions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      const solution = fromApiSolution(result.solution);
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, solutions: [...post.solutions, solution], comments: post.comments + 1 }
        : post));
      setSelectedPost(null);
      notify("Solution submitted for review.");
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  const likePost = async (id) => {
    if (!requireLogin()) return;
    const post = posts.find((item) => item.id === id);
    if (!post) return;
    try {
      const result = await apiRequest(`/api/problems/${encodeURIComponent(id)}/reaction`, {
        method: post.viewerReacted ? "DELETE" : "POST",
      });
      setPosts((current) => current.map((item) => item.id === id
        ? { ...item, likes: result.count, viewerReacted: result.reacted }
        : item));
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  const sendMessage = async () => {
    if (!chatText.trim() || !activeChat || !requireLogin()) return;
    try {
      const result = await apiRequest(`/api/conversations/${encodeURIComponent(activeChat)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chatText.trim() }),
      });
      const message = result.message;
      setMessages((current) => [...current, {
        id: message.id,
        from: "You",
        text: message.text,
        time: new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      }]);
      setChatText("");
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  const login = async (name, email, password, mode, confirmPassword) => {
    const endpoint = mode === "Signup" ? "/api/auth/register" : "/api/auth/login";
    const payload = mode === "Signup"
      ? { name, email, password, confirmPassword }
      : { email, password };
    const result = await apiRequest(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (mode === "Signup") return result;
    setUser(result.user);
    setFeedRefresh((value) => value + 1);
    setShowAuth(false);
    setShowStartup(false);
    notify("Welcome back!");
  };

  const resendVerification = (email) => apiRequest("/api/auth/resend-verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  const verifyEmail = async () => {
    setVerificationSubmitting(true);
    setVerificationError("");
    try {
      const result = await apiRequest("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verificationToken }),
      });
      setVerificationStatus(result.message);
    } catch (verifyError) {
      setVerificationError(verifyError.message);
    } finally {
      setVerificationSubmitting(false);
    }
  };

  const closeVerification = () => {
    setVerificationToken("");
    setVerificationStatus("");
    setVerificationError("");
    const url = new URL(window.location.href);
    url.searchParams.delete("verifyEmail");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const continueToLogin = () => {
    closeVerification();
    setAuthMode("Login");
    setShowAuth(true);
  };

  const logout = async () => {
    await apiRequest("/api/auth/logout", { method: "POST" });
    setUser(null);
    setFeedRefresh((value) => value + 1);
    setPage("Overview");
    setShowAuth(false);
    setShowStartup(true);
    notify("You have been signed out.");
  };

  const go = (name) => {
    if (
      ["My Posts", "My Solutions", "Private Chat", "Notifications"].includes(name) &&
      !requireLogin()
    ) {
      setPage(name);
      setSelectedPost(null);
      return;
    }
    setPage(name);
    setSelectedPost(null);
    setError("");
  };
  const displayUser = user || { name: "Guest", email: "" };
  const ownedPosts = user ? posts.filter((post) => post.authorId === user.id) : [];
  const mySolutions = mySolutionRows.length
    ? mySolutionRows
    : posts.flatMap((post) => post.solutions
      .filter((solution) => solution.authorId === user?.id)
      .map((solution) => ({ ...solution, postTitle: post.title, postId: post.id })));
  const unread = notifications.filter(n => n.unread).length;

  if (authLoading) {
    return <div className="startup-loading"><div className="startup-logo">A<span>+</span></div><p>Loading AcadLink…</p></div>;
  }

  if (!user && showStartup) {
    return <StartupPage
      error={error}
      onDismissError={() => setError("")}
      onLogin={() => { setAuthMode("Login"); setShowAuth(true); }}
      onSignup={() => { setAuthMode("Signup"); setShowAuth(true); }}
      onBrowse={() => { setShowStartup(false); setPage("Overview"); setError(""); }}
      showAuth={showAuth}
      authMode={authMode}
      setAuthMode={setAuthMode}
      onCloseAuth={() => setShowAuth(false)}
      onLoginSubmit={login}
      onResendVerification={resendVerification}
      verificationToken={verificationToken}
      verificationStatus={verificationStatus}
      verificationError={verificationError}
      verificationSubmitting={verificationSubmitting}
      onVerifyEmail={verifyEmail}
      onCloseVerification={closeVerification}
      onContinueToLogin={continueToLogin}
    />;
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => go("Overview")}><div className="brand-mark">A<span>+</span></div><div><b>Acad<span>.</span>Link</b><small>STUDENT COMMUNITY</small></div></button>
      <div className="profile-mini"><Avatar initials={getInitials(displayUser.name)}/><div><b>{displayUser.name}</b><small>{authLoading ? "Checking account…" : user ? "Student account" : "Guest account"}</small></div><span className="online-dot"/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{navItems.filter(([name]) => name !== "Admin Panel" || user?.role === "ADMIN").map(([name, icon]) => <button key={name} className={`nav-link ${page===name ? "active":""}`} onClick={() => go(name)}><span className="nav-icon">{icon}</span>{name}{name==="Notifications" && unread>0 && <em>{unread}</em>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon">✦</div><b>Learn together</b><p>Every question is a chance to grow.</p><button onClick={() => { if (requireLogin()) setShowComposer(true); }}>Ask a question <span>↗</span></button></div><button className="nav-link" onClick={() => user ? logout().catch((logoutError) => setError(logoutError.message)) : setShowAuth(true)}><span className="nav-icon">{user ? "↪" : "⚙"}</span>{user ? "Sign out" : "Log in"}</button></div>
      <div className="sidebar-foot">Made for students, by students <span>♥</span></div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="mobile-brand">Acad<span>.</span>Link</div>
        <div className="breadcrumb">Workspace <span>/</span> <b>{page}</b></div>
        <div className="top-actions"><label className="global-search"><span>⌕</span><input value={query} onChange={e=>{setQuery(e.target.value); if(page==="Overview") setPage("Explore Problems");}} placeholder="Search problems, subjects..." /><kbd>⌘ K</kbd></label><button className="icon-button" title="Notifications" onClick={()=>go("Notifications")}>♧{unread>0&&<i/>}</button><button className="top-avatar" onClick={()=>user ? logout().catch((logoutError) => setError(logoutError.message)) : setShowAuth(true)}>{getInitials(displayUser.name)}</button></div>
      </header>

      <div className="content">
        {error && <div className="form-error" role="alert">{error}<button className="text-btn" onClick={() => setError("")}>Dismiss</button></div>}
        {postsLoading && <div className="empty-state" role="status">Loading community problems…</div>}
        {page==="Overview" && <Overview user={displayUser} posts={posts} go={go} setShowComposer={setShowComposer} setSelectedPost={setSelectedPost} likePost={likePost} />}
        {page==="Explore Problems" && <><PageHeading eyebrow="COMMUNITY KNOWLEDGE" title="Explore problems" subtitle="Find questions, share what you know, and learn something new." action={<button className="primary-btn" onClick={()=>{ if (requireLogin()) setShowComposer(true); }}>＋ Post a problem</button>}/><FilterBar filterSubject={filterSubject} setFilterSubject={setFilterSubject} filterStatus={filterStatus} setFilterStatus={setFilterStatus}/><PostList posts={filteredPosts} setSelectedPost={setSelectedPost} likePost={likePost} currentUser={user?.name}/></>}
        {page==="My Posts" && <><PageHeading eyebrow="YOUR ACTIVITY" title="My posts" subtitle="Questions you have shared with the community." action={<button className="primary-btn" onClick={()=>{ if (requireLogin()) setShowComposer(true); }}>＋ Post a problem</button>}/><PostList posts={ownedPosts} setSelectedPost={setSelectedPost} likePost={likePost} currentUser={user?.name} empty="You haven't posted any problems yet."/></>}
        {page==="My Solutions" && <><PageHeading eyebrow="YOUR CONTRIBUTIONS" title="My solutions" subtitle="Track the explanations you have submitted."/><div className="solution-list">{mySolutions.length ? mySolutions.map(s=><div className="solution-row" key={s.id}><div className="solution-symbol">✎</div><div className="solution-main"><b>{s.postTitle}</b><p>{s.text}</p><small>Submitted {s.time}</small></div><Status status={s.status}/></div>) : <Empty icon="✎" title="No solutions yet" text="Help another student by answering a problem."/ >}</div></>}
        {page==="Private Chat" && <><PageHeading eyebrow="STAY CONNECTED" title="Private chat" subtitle="Continue a conversation after a solution is approved."/><div className="chat-layout"><div className="chat-contacts"><div className="contact-title">MESSAGES <span>{conversations.length}</span></div>{conversations.map((conversation)=><button className={`contact ${activeChat===conversation.id?"selected":""}`} onClick={()=>setActiveChat(conversation.id)} key={conversation.id}><Avatar initials={getInitials(conversation.peer.name)}/><span><b>{conversation.peer.name}</b><small>{conversation.problem.title}</small></span>{conversation.unreadCount>0&&<em>{conversation.unreadCount}</em>}</button>)}</div>{activeChat ? <div className="chat-window"><div className="chat-head"><Avatar initials={getInitials(conversations.find((conversation)=>conversation.id===activeChat)?.peer.name)}/><div><b>{conversations.find((conversation)=>conversation.id===activeChat)?.peer.name}</b><small>Private conversation · {conversations.find((conversation)=>conversation.id===activeChat)?.problem.title}</small></div><span className="secure-label">🔒 Private</span></div><div className="chat-messages">{messages.map((m,i)=><div className={`message ${m.from==="You"?"mine":""}`} key={m.id || i}><div>{m.text}</div><small>{m.time}</small></div>)}</div><div className="chat-compose"><input value={chatText} onChange={e=>setChatText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendMessage()} placeholder="Type a message..." /><button onClick={sendMessage}>➤</button></div><p className="chat-note">Messages refresh automatically and are private to the approved solution participants.</p></div> : <Empty icon="▣" title="No conversations yet" text="An approved solution unlocks private chat between its participants."/>}</div></>}
        {page==="Notifications" && <><PageHeading eyebrow="UPDATES" title="Notifications" subtitle="Stay up to date with replies, approvals, and activity." action={<button className="text-btn" onClick={async()=>{try{await apiRequest("/api/notifications/read-all",{method:"PATCH",headers:{"Content-Type":"application/json"},body:"{}"});setNotifications(notifications.map(n=>({...n,unread:false})));}catch(readError){setError(readError.message);}}}>Mark all as read</button>}/><div className="notification-list">{notifications.length?notifications.map(n=><div className={`notification ${n.unread?"unread":""}`} key={n.id}><div className="notification-icon">♧</div><div><p>{n.text}</p><small>{n.time}</small></div>{n.unread&&<span className="unread-dot"/>}</div>):<Empty icon="♧" title="You're all caught up" text="Updates about your posts and solutions will appear here."/ >}</div></>}
        {page==="Admin Panel" && <>{user?.role==="ADMIN"?<><PageHeading eyebrow="ADMINISTRATION" title="Admin panel" subtitle="Community activity from the AcadLink backend."/><div className="stats-grid"><Stat label="Total students" value={adminStats?.users ?? "—"} icon="♙"/><Stat label="Total problems" value={adminStats?.problems ?? "—"} icon="▤"/><Stat label="Solutions shared" value={adminStats?.solutions ?? "—"} icon="✎"/><Stat label="Conversations" value={adminStats?.conversations ?? "—"} icon="◷"/></div></>:<Empty icon="⚙" title="Admin access required" text="Sign in with an administrator account to view community controls."/ >}</>}
      </div>
      <footer className="main-footer"><span>© 2026 AcadLink</span><span>Built for a smarter student community <b>♥</b></span></footer>
    </main>

    {selectedPost && <PostDetail post={posts.find(p=>p.id===selectedPost.id)||selectedPost} user={user} onClose={()=>setSelectedPost(null)} onAddSolution={addSolution} onUpdateSolution={updateSolution}/>}
    {showComposer && <Composer onClose={()=>setShowComposer(false)} onSubmit={addPost} fileRef={fileRef}/>}
    {showAuth && <AuthModal mode={authMode} setMode={setAuthMode} onClose={()=>setShowAuth(false)} onLogin={login} onResendVerification={resendVerification}/>}
    {verificationToken && <EmailVerificationModal status={verificationStatus} error={verificationError} submitting={verificationSubmitting} onVerify={verifyEmail} onClose={closeVerification} onContinue={continueToLogin}/>}
    {toast && <div className="toast">✓ {toast}</div>}
  </div>;
}

function PageHeading({eyebrow,title,subtitle,action}) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>; }
function Status({status}) { return <span className={`status status-${status.toLowerCase()}`}><i/>{status}</span>; }
function Stat({label,value,icon}) { return <div className="stat-card"><span>{icon}</span><div><b>{value}</b><small>{label}</small></div></div>; }
function Empty({icon,title,text}) { return <div className="empty-state"><div>{icon}</div><b>{title}</b><p>{text}</p></div>; }

function StartupPage({error,onDismissError,onLogin,onSignup,onBrowse,showAuth,authMode,setAuthMode,onCloseAuth,onLoginSubmit,onResendVerification,verificationToken,verificationStatus,verificationError,verificationSubmitting,onVerifyEmail,onCloseVerification,onContinueToLogin}) {
  return <div className="startup-page">
    <header className="startup-nav">
      <a className="startup-brand" href="#home" aria-label="AcadLink home"><span className="startup-logo">A<span>+</span></span><span><b>Acad<span>.</span>Link</b><small>STUDENT COMMUNITY</small></span></a>
      <nav aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#community">Community</a><button className="startup-login" onClick={onLogin}>Log in</button><button className="primary-btn" onClick={onSignup}>Join AcadLink <span>↗</span></button></nav>
    </header>
    <main id="home" className="startup-main">
      {error && <div className="startup-error" role="alert">{error}<button className="text-btn" onClick={onDismissError}>Dismiss</button></div>}
      <section className="startup-hero">
        <div className="startup-copy">
          <div className="startup-kicker"><span>✦</span> YOUR LEARNING COMMUNITY</div>
          <h1>Big questions.<br/>Better answers.<br/><span>Stronger together.</span></h1>
          <p>Get unstuck, share what you know, and learn alongside students who are figuring it out too.</p>
          <div className="startup-actions"><button className="startup-join" onClick={onSignup}>Get started for free <span>↗</span></button><button className="startup-browse" onClick={onBrowse}>Explore as a guest <span>→</span></button></div>
          <div className="startup-trust"><span className="trust-avatars"><i>R</i><i>A</i><i>M</i><i>+</i></span><span>A community built around helping each other learn</span></div>
        </div>
        <div className="startup-visual" aria-label="Example student question and answer">
          <div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/>
          <div className="visual-spark spark-a">✦</div><div className="visual-spark spark-b">✧</div>
          <div className="question-preview">
            <div className="preview-label"><span>JAVA</span><span className="preview-open">● OPEN</span></div>
            <h2>How does recursion work?</h2>
            <p>I understand the base case, but how does the function know when to stop calling itself?</p>
            <div className="preview-author"><span className="preview-avatar">SK</span><span><b>Sam K.</b><small>Asked just now</small></span><span className="preview-replies">↗ 3 helpful replies</span></div>
          </div>
          <div className="answer-preview"><span className="answer-check">✓</span><div><b>That's a great question!</b><p>Think of the base case as the point where recursion can safely stop…</p><small>Helpful explanation <span>♥</span></small></div></div>
          <div className="visual-note"><span>✎</span> Learn by sharing what you know</div>
        </div>
      </section>
      <section className="startup-features" id="how-it-works">
        <div className="startup-section-title"><div className="startup-kicker">LEARN BETTER, TOGETHER</div><h2>One place to ask, share, and grow.</h2><p>Whether you're stuck on a tough topic or ready to help, you belong here.</p></div>
        <div className="feature-grid">
          <article className="feature-card"><span className="feature-icon feature-blue">?</span><h3>Ask without hesitation</h3><p>Post a question, add context, and get thoughtful help from fellow students.</p></article>
          <article className="feature-card"><span className="feature-icon feature-green">✎</span><h3>Share what you know</h3><p>Explain a concept in your own words and make someone's next step easier.</p></article>
          <article className="feature-card"><span className="feature-icon feature-gold">✦</span><h3>Grow as a community</h3><p>Explore subjects, discover solutions, and celebrate learning together.</p></article>
        </div>
      </section>
      <section className="startup-cta" id="community"><div><span className="startup-kicker">YOUR NEXT “AHA!” MOMENT STARTS HERE</span><h2>Curiosity is better shared.</h2><p>Join AcadLink and make your next question count.</p></div><button className="startup-join" onClick={onSignup}>Join the community <span>↗</span></button></section>
    </main>
    <footer className="startup-footer"><span>© 2026 AcadLink</span><span>Made for students, by students <b>♥</b></span></footer>
    {showAuth && <AuthModal mode={authMode} setMode={setAuthMode} onClose={onCloseAuth} onLogin={onLoginSubmit} onResendVerification={onResendVerification}/>}
    {verificationToken && <EmailVerificationModal status={verificationStatus} error={verificationError} submitting={verificationSubmitting} onVerify={onVerifyEmail} onClose={onCloseVerification} onContinue={onContinueToLogin}/>}
  </div>;
}

function Overview({user,posts,go,setShowComposer,setSelectedPost,likePost}) {
  const recent=posts.slice(0,3);
  return <>
    <section className="welcome-banner"><div className="welcome-copy"><div className="eyebrow light">YOUR STUDENT COMMUNITY</div><h1>Ask. Share. <span>Solve.</span><br/>Together.</h1><p>Have a question? Someone here has an answer.<br/>Share what you know and grow together.</p><button className="white-btn" onClick={()=>setShowComposer(true)}>＋ Ask a question</button></div><div className="banner-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-bubble bubble-one">?</div><div className="art-bubble bubble-two">✦</div><div className="art-book">▤</div><div className="art-caption">Knowledge grows<br/>when we share it.</div></div><div className="banner-shape"/></section>
    <div className="welcome-line"><div><span className="wave">✦</span> Welcome, <b>{user.name.split(" ")[0]}!</b><small> Here's what's happening in your community.</small></div><button className="text-btn" onClick={()=>go("Explore Problems")}>Explore all problems ↗</button></div>
    <div className="stats-grid"><Stat label="Community problems" value={posts.length} icon="▤"/><Stat label="Solutions shared" value={posts.reduce((a,p)=>a+p.solutions.length,0)} icon="✎"/><Stat label="Approved solutions" value={posts.reduce((a,p)=>a+p.solutions.filter(s=>s.status==="Approved").length,0)} icon="✓"/><Stat label="Subjects covered" value="8+" icon="✦"/></div>
    <div className="section-head"><div><h2>Recent problems</h2><p>Questions students are discussing right now.</p></div><button className="text-btn" onClick={()=>go("Explore Problems")}>View all ↗</button></div>
    <PostList posts={recent} setSelectedPost={setSelectedPost} likePost={likePost} currentUser={user.name}/>
    <div className="bottom-promo"><div className="promo-icon">✧</div><div><b>Know something that could help?</b><p>Your explanation might be exactly what another student needs.</p></div><button className="primary-btn" onClick={()=>setShowComposer(true)}>Share your knowledge ↗</button></div>
  </>;
}

function FilterBar({filterSubject,setFilterSubject,filterStatus,setFilterStatus}) {
  return <div className="filter-bar"><label className="filter-select"><span>Subject</span><select value={filterSubject} onChange={e=>setFilterSubject(e.target.value)}>{subjects.map(s=><option key={s}>{s}</option>)}</select></label><label className="filter-select"><span>Status</span><select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}>{["All","Open","Closed"].map(s=><option key={s}>{s}</option>)}</select></label></div>;
}
function PostList({posts,setSelectedPost,likePost,currentUser,empty="No problems found. Try changing your filters."}) {
  return <div className="post-list">{posts.length ? posts.map(p=><article className="post-card" key={p.id}><div className="post-top"><div className="post-author"><Avatar initials={p.initials} small/><div><b>{p.author}</b><small>{p.time} <span>·</span> {p.subject}</small></div></div><Status status={p.status}/></div><button className="post-title" onClick={()=>setSelectedPost(p)}>{p.title}</button><p className="post-excerpt">{p.body}</p>{p.imageUrl&&<img className="post-excerpt-image" src={p.imageUrl} alt={`Attachment to ${p.title}`} loading="lazy"/>}<div className="post-bottom"><div className="post-metrics"><button aria-pressed={p.viewerReacted} onClick={()=>likePost(p.id)}>♡ {p.likes}</button><button onClick={()=>setSelectedPost(p)}>▢ {p.solutions.length} solutions</button></div><button className="view-link" onClick={()=>setSelectedPost(p)}>View discussion <span>→</span></button></div></article>) : <Empty icon="⌕" title="Nothing to show" text={empty}/>}</div>;
}

function Composer({onClose,onSubmit,fileRef}) {
  const [subject,setSubject]=useState("Java"),[title,setTitle]=useState(""),[body,setBody]=useState(""),[file,setFile]=useState(null),[error,setError]=useState(""),[submitting,setSubmitting]=useState(false);
  const chooseFile=(e)=>{const f=e.target.files?.[0];if(f){setFile(f);}};
  const submit=async(e)=>{e.preventDefault();if(!title.trim()||!body.trim()){setError("Please add a subject and describe your problem.");return;}setSubmitting(true);setError("");try{await onSubmit({subject,title:title.trim(),body:body.trim(),file});}catch(submitError){setError(submitError.message);}finally{setSubmitting(false);}};
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form className="modal composer-modal" onSubmit={submit}><div className="modal-head"><div><div className="eyebrow">COMMUNITY QUESTION</div><h2>Create a post</h2><p>Explain what you're stuck on. The community is here to help.</p></div><button type="button" className="close-btn" onClick={onClose}>×</button></div><label className="form-label">Subject<select value={subject} onChange={e=>setSubject(e.target.value)}>{subjects.slice(1).map(s=><option key={s}>{s}</option>)}</select></label><label className="form-label">Question title<input maxLength="160" required value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. How do I solve this Java error?"/></label><label className="form-label">Describe your problem<textarea maxLength="10000" rows="5" required value={body} onChange={e=>setBody(e.target.value)} placeholder="Add details, what you tried, and where you are stuck..."/></label><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={chooseFile}/><button type="button" className="upload-box" onClick={()=>fileRef.current?.click()}><span>▧</span><b>{file?file.name:"Add an image or screenshot"}</b><small>Optional · JPEG, PNG, WebP or GIF · max 2 MB</small></button>{error&&<p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn" disabled={submitting}>{submitting?"Publishing…":"Publish problem ↗"}</button></div></form></div>;
}

function PostDetail({post,user,onClose,onAddSolution,onUpdateSolution}) {
  const [answer,setAnswer]=useState("");
  const [submitting,setSubmitting]=useState(false);
  const isOwner=Boolean(user && post.authorId===user.id);
  const approved=post.solutions.some(s=>s.status==="Approved");
  const submitAnswer=async()=>{if(!answer.trim()||submitting)return;setSubmitting(true);try{await onAddSolution(post.id,answer);}finally{setSubmitting(false);}};
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="modal detail-modal"><div className="modal-head"><div><div className="eyebrow">{post.subject.toUpperCase()} · DISCUSSION</div><h2>{post.title}</h2><p>Posted by {post.author} · {post.time}</p></div><button className="close-btn" onClick={onClose}>×</button></div><div className="detail-body">{post.body}</div>{post.imageUrl&&<img className="detail-image" src={post.imageUrl} alt={`Attachment to ${post.title}`}/>}<div className="detail-status"><Status status={post.status}/><span>{post.solutions.length} solutions submitted</span></div><div className="detail-divider"/><h3>Solutions & explanations</h3>{post.solutions.length?post.solutions.map(s=><div className="answer-card" key={s.id}><div className="answer-head"><div className="post-author"><Avatar initials={s.initials} small/><div><b>{s.author}</b><small>{s.time}</small></div></div><Status status={s.status}/></div><p>{s.text}</p>{isOwner&&s.authorId!==user.id&&s.status==="Waiting"&&<div className="answer-actions"><button className="approve-btn" onClick={()=>onUpdateSolution(post.id,s.id,"Approved")}>✓ Approve</button><button className="reject-btn" onClick={()=>onUpdateSolution(post.id,s.id,"Rejected")}>✕ Reject</button></div>}{isOwner&&s.status==="Approved"&&<div className="approved-note">✓ Approved · Private chat is available to the participants</div>}</div>):<p className="muted-text">No solutions yet. Be the first to help.</p>}<div className="detail-divider"/><h3>Share your solution</h3><textarea className="answer-input" rows="3" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Write a helpful explanation..."/><div className="modal-actions"><button className="secondary-btn" onClick={onClose}>Close</button><button className="primary-btn" disabled={!answer.trim()||submitting} onClick={submitAnswer}>{submitting?"Submitting…":"Submit solution ↗"}</button></div>{approved&&<p className="chat-unlock">An approved solution is available. Start a private chat with the solution participants.</p>}</div></div>;
}

function AuthModal({mode,setMode,onClose,onLogin,onResendVerification}) {
  const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[error,setError]=useState(""),[errorCode,setErrorCode]=useState(""),[message,setMessage]=useState(""),[submitting,setSubmitting]=useState(false);
  const submit=async(e)=>{e.preventDefault();setError("");setErrorCode("");setMessage("");if(mode==="Signup"&&password!==confirmPassword){setError("Passwords do not match.");return;}setSubmitting(true);try{const result=await onLogin(name.trim(),email.trim(),password,mode,confirmPassword);if(result?.message)setMessage(result.message);}catch(authError){setError(authError.message);setErrorCode(authError.code||"");}finally{setSubmitting(false);}};
  const resend=async()=>{setSubmitting(true);setError("");setErrorCode("");setMessage("");try{const result=await onResendVerification(email.trim());setMessage(result.message);}catch(resendError){setError(resendError.message);setErrorCode(resendError.code||"");}finally{setSubmitting(false);}};
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form className="modal auth-modal" onSubmit={submit}><button type="button" className="close-btn auth-close" onClick={onClose}>×</button><div className="auth-logo">A<span>+</span></div><div className="eyebrow">STUDENT COMMUNITY</div><h2>{mode==="Login"?"Welcome back":"Create your account"}</h2><p>{mode==="Login"?"Log in to continue learning together.":"Join students who ask, share, and solve together."}</p>{mode==="Signup"&&<label className="form-label">Full name<input required maxLength="80" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}<label className="form-label">Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>{!message&&<><label className="form-label">Password<input required type="password" minLength="8" maxLength="72" autoComplete={mode==="Login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>{mode==="Signup"&&<label className="form-label">Confirm password<input required type="password" minLength="8" maxLength="72" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter your password again"/></label>}</>}{error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}{(errorCode==="EMAIL_NOT_VERIFIED"||errorCode==="EMAIL_DELIVERY_FAILED")&&<button type="button" className="secondary-btn" disabled={submitting} onClick={resend}>{submitting?"Please wait…":"Resend verification email"}</button>}{!message&&<button className="primary-btn auth-submit" disabled={submitting}>{submitting?"Please wait…":mode==="Login"?"Log in ↗":"Create account ↗"}</button>}<div className="auth-switch">{mode==="Login"?"New to the community?":"Already have an account?"} <button type="button" onClick={()=>{setError("");setErrorCode("");setMessage("");setMode(mode==="Login"?"Signup":"Login");}}>{mode==="Login"?"Sign up":"Log in"}</button></div></form></div>;
}

function EmailVerificationModal({status,error,submitting,onVerify,onClose,onContinue}) {
  return <div className="modal-backdrop" role="presentation"><section className="modal verification-modal" role="dialog" aria-modal="true" aria-labelledby="verification-title"><button type="button" className="close-btn auth-close" onClick={onClose} aria-label="Close">×</button><div className="auth-logo">A<span>+</span></div><div className="eyebrow">EMAIL VERIFICATION</div><h2 id="verification-title">{status?"Email verified":"Verify your email"}</h2><p>{status||"Confirm that this email address belongs to you before signing in."}</p>{error&&<p className="form-error" role="alert">{error}</p>}<div className="modal-actions">{status?<button className="primary-btn" onClick={onContinue}>Continue to log in</button>:<><button className="secondary-btn" onClick={onClose}>Not now</button><button className="primary-btn" disabled={submitting} onClick={onVerify}>{submitting?"Verifying…":"Verify email"}</button></>}</div></section></div>;
}
export default App;