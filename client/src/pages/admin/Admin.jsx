import { useState } from "react";
import AdminDashboard from "./AdminDashboard";
import AdminUsers from "./AdminUsers";
import AdminComments from "./AdminComments";
import AdminNativeShorts from "./AdminNativeShorts";

const tabs = [["dashboard", "Dashboard"], ["users", "Foydalanuvchilar"], ["comments", "Izohlar"], ["shorts", "Mahalliy Shorts"]];

export default function Admin() {
  const [tab, setTab] = useState("dashboard");
  return (
    <>
      <h2 className="title">Admin panel</h2>
      <div className="tabs">
        {tabs.map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === "dashboard" && <AdminDashboard />}
      {tab === "users" && <AdminUsers />}
      {tab === "comments" && <AdminComments />}
      {tab === "shorts" && <AdminNativeShorts />}
    </>
  );
}
