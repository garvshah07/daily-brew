import { useEffect, useState } from "react";
import {
  fetchTickets,
  searchOrders,
  sendTicketReply,
} from "../api/dailyBrewApi.js";
import {
  DelayedBadge,
  MultiTicketBadge,
  OrderStatusBadge,
} from "./StatusBadge.jsx";

const DEMO_CHIPS = [
  { label: "9876500011 (Asha R · Multi-Ticket)", query: "9876500011" },
  { label: "DB10234 (Returned)", query: "DB10234" },
  { label: "BD772110 (AWB · Delivered)", query: "BD772110" },
  { label: "DB10242 (Delayed >7d)", query: "DB10242" },
];

function formatDate(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SupportDashboard({ onDataSourceDetected }) {
  const [searchInput, setSearchInput] = useState("9876500011");
  const [searchResult, setSearchResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [statusFilter, setStatusFilter] = useState("open");
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketError, setTicketError] = useState("");

  const [draftReplies, setDraftReplies] = useState({});
  const [resolvingId, setResolvingId] = useState("");
  const [toast, setToast] = useState("");

  async function runOrderSearch(query) {
    const trimmed = query.trim();
    if (!trimmed) return;

    setSearchInput(trimmed);
    setSearching(true);
    setSearchError("");
    try {
      const data = await searchOrders(trimmed);
      setSearchResult(data);
      if (data.dataSource && onDataSourceDetected) {
        onDataSourceDetected(data.dataSource);
      }
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setSearching(false);
    }
  }

  async function loadTickets(status = statusFilter) {
    setLoadingTickets(true);
    setTicketError("");
    try {
      const data = await fetchTickets(status);
      setTickets(data.tickets || []);
      if (data.dataSource && onDataSourceDetected) {
        onDataSourceDetected(data.dataSource);
      }
      setDraftReplies((prev) => {
        const next = { ...prev };
        for (const t of data.tickets || []) {
          if (next[t.ticket_id] === undefined) {
            next[t.ticket_id] = t.suggestedReply || "";
          }
        }
        return next;
      });
    } catch (err) {
      setTicketError(err.message);
    } finally {
      setLoadingTickets(false);
    }
  }

  useEffect(() => {
    runOrderSearch("9876500011");
    loadTickets("open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilterChange(nextStatus) {
    setStatusFilter(nextStatus);
    loadTickets(nextStatus);
  }

  async function handleResolve(ticketId) {
    const replyText = (draftReplies[ticketId] || "").trim();
    if (!replyText) {
      setTicketError(`Please enter a reply before resolving ${ticketId}.`);
      return;
    }

    setResolvingId(ticketId);
    setTicketError("");
    setToast("");
    try {
      await sendTicketReply(ticketId, replyText);
      setToast(`Ticket ${ticketId} replied and marked resolved.`);
      await loadTickets(statusFilter);
      if (searchInput.trim()) {
        await runOrderSearch(searchInput);
      }
    } catch (err) {
      setTicketError(err.message);
    } finally {
      setResolvingId("");
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    runOrderSearch(searchInput);
  }

  return (
    <div className="space-y-6">
      {/* Search Bar & Demo Chips */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Where Is My Order? — Customer Lookup
            </h2>
            <p className="text-xs text-stone-500">
              Search 1,000 orders by 10-digit phone, Order ID, or courier AWB.
            </p>
          </div>
          <form onSubmit={handleSearchSubmit} className="flex w-full gap-2 md:max-w-md">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Phone (9876500011), Order ID (DB10234), or AWB..."
              className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-stone-500">Quick demos:</span>
          {DEMO_CHIPS.map((chip) => (
            <button
              key={chip.query}
              type="button"
              onClick={() => runOrderSearch(chip.query)}
              className="rounded-full border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {searchError && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {searchError}
          </p>
        )}
      </section>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* Main Split Grid: Customer Orders (Left) + Open Tickets Queue (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Customer Orders Panel */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  Customer Orders (Newest First)
                </h3>
                {searchResult?.found && (
                  <p className="mt-0.5 text-xs text-stone-600">
                    <span className="font-medium text-stone-900">
                      {searchResult.customer.name}
                    </span>{" "}
                    · {searchResult.customer.phone}
                    {searchResult.customer.pincode
                      ? ` · PIN ${searchResult.customer.pincode}`
                      : ""}
                  </p>
                )}
              </div>

              {searchResult?.found && (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {searchResult.flags.isDelayed && <DelayedBadge />}
                  {searchResult.flags.hasMultipleOpenTickets && (
                    <MultiTicketBadge count={searchResult.flags.openTicketCount} />
                  )}
                </div>
              )}
            </div>

            {!searchResult && !searching && (
              <p className="mt-4 text-sm text-stone-500">
                Enter a phone number, Order ID, or AWB to view customer orders.
              </p>
            )}

            {searchResult && !searchResult.found && (
              <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                No customer orders found for <strong>{searchResult.query}</strong>.
              </div>
            )}

            {searchResult?.found && (
              <div className="mt-4 space-y-3">
                {searchResult.orders.map((order) => (
                  <div
                    key={order.order_id}
                    className={`rounded-xl border p-4 ${
                      order.isDelayed
                        ? "border-red-200 bg-red-50/40"
                        : "border-stone-200 bg-stone-50/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-stone-900">
                          {order.order_id}
                        </span>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      {order.isDelayed && <DelayedBadge />}
                    </div>

                    <p className="mt-2 text-sm font-medium text-stone-800">
                      {order.items}
                    </p>

                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-stone-600">
                      <div>
                        <span className="text-stone-400">Courier:</span>{" "}
                        {order.courier}
                      </div>
                      <div>
                        <span className="text-stone-400">AWB:</span>{" "}
                        <span className="font-mono">{order.awb}</span>
                      </div>
                      <div>
                        <span className="text-stone-400">Total:</span> ₹
                        {order.total_inr}
                      </div>
                      <div>
                        <span className="text-stone-400">Age:</span>{" "}
                        {order.daysSinceOrder}d ago
                      </div>
                    </div>

                    <p className="mt-2 text-[11px] text-stone-500">
                      Placed: {formatDate(order.created_at)} · PIN {order.pincode}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Open Tickets Queue */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  Support Ticket Queue ({tickets.length})
                </h3>
                <p className="text-xs text-stone-500">
                  Auto-enriched with latest order context and suggested replies.
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs">
                {["open", "resolved", "all"].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleFilterChange(tab)}
                    className={`rounded-md px-3 py-1.5 font-medium capitalize transition ${
                      statusFilter === tab
                        ? "bg-white text-stone-900 shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {ticketError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {ticketError}
              </p>
            )}

            {loadingTickets ? (
              <p className="py-8 text-center text-sm text-stone-500">
                Loading support tickets...
              </p>
            ) : tickets.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">
                No {statusFilter === "all" ? "" : statusFilter} tickets found.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {tickets.map((ticket) => {
                  const isOpen = ticket.status === "open";
                  const latest = ticket.latestOrder;
                  return (
                    <article
                      key={ticket.ticket_id}
                      className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-stone-900">
                              {ticket.ticket_id}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                isOpen
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-900"
                              }`}
                            >
                              {ticket.status}
                            </span>
                            {ticket.isDelayed && <DelayedBadge />}
                            {ticket.hasMultipleOpenTickets && (
                              <MultiTicketBadge count={ticket.openTicketCount} />
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-stone-900">
                            {ticket.subject}
                          </h4>
                        </div>

                        <button
                          type="button"
                          onClick={() => runOrderSearch(ticket.customer_phone)}
                          className="rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-amber-300 hover:bg-amber-50"
                        >
                          {ticket.customer_name} · {ticket.customer_phone}
                        </button>
                      </div>

                      <p className="mt-2 text-sm text-stone-700">{ticket.message}</p>

                      {latest && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-xs text-stone-600">
                          <span className="font-semibold text-stone-800">
                            Order {latest.order_id}:
                          </span>
                          <OrderStatusBadge status={latest.status} />
                          <span>
                            {latest.courier} ({latest.awb}) · {latest.daysSinceOrder}d
                            ago
                          </span>
                        </div>
                      )}

                      {isOpen ? (
                        <div className="mt-3 space-y-2">
                          <label className="block text-xs font-medium text-stone-600">
                            Suggested Reply (editable)
                          </label>
                          <textarea
                            rows={3}
                            value={draftReplies[ticket.ticket_id] ?? ""}
                            onChange={(e) =>
                              setDraftReplies((prev) => ({
                                ...prev,
                                [ticket.ticket_id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-stone-300 p-2.5 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-stone-400">
                              Created {formatDate(ticket.created_at)}
                            </span>
                            <button
                              type="button"
                              disabled={resolvingId === ticket.ticket_id}
                              onClick={() => handleResolve(ticket.ticket_id)}
                              className="rounded-lg bg-amber-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
                            >
                              {resolvingId === ticket.ticket_id
                                ? "Sending..."
                                : "Send Reply & Resolve"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                          <span className="font-semibold">Sent Reply:</span>{" "}
                          {ticket.reply || "—"}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
