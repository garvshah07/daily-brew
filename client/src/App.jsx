import { useEffect, useState } from "react";
import { checkHealth } from "./api/dailyBrewApi.js";
import BrewBuddyChat from "./components/BrewBuddyChat.jsx";
import SupportDashboard from "./components/SupportDashboard.jsx";

export default function App() {
  const [activeTab, setActiveTab] = useState("support");
  const [apiStatus, setApiStatus] = useState("checking");
  const [dataSource, setDataSource] = useState("");

  useEffect(() => {
    checkHealth()
      .then((res) => {
        setApiStatus(res.status === "ok" ? "online" : "error");
        if (res.database === "connected") {
          setDataSource("mongodb");
        }
      })
      .catch(() => setApiStatus("offline"));
  }, []);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-900 text-sm font-bold text-amber-50">
              DB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-stone-900">
                  Daily Brew Console
                </h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    apiStatus === "online"
                      ? "bg-emerald-100 text-emerald-800"
                      : apiStatus === "checking"
                      ? "bg-stone-100 text-stone-600"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  API {apiStatus}
                </span>
                {dataSource && (
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium uppercase text-stone-600">
                    {dataSource === "mongodb" ? "MongoDB" : "CSV Fallback"}
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500">
                Internal Order Support Desk &amp; Brew Buddy AI Assistant
              </p>
            </div>
          </div>

          <nav className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("support")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === "support"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Order &amp; Ticket Support (Part C)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === "chat"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Brew Buddy Assistant (Part B)
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "support" ? (
          <SupportDashboard onDataSourceDetected={setDataSource} />
        ) : (
          <BrewBuddyChat />
        )}
      </main>
    </div>
  );
}
