const ORDER_STATUS_STYLES = {
  packed: "bg-amber-100 text-amber-900 border-amber-200",
  shipped: "bg-sky-100 text-sky-900 border-sky-200",
  delivered: "bg-emerald-100 text-emerald-900 border-emerald-200",
  returned: "bg-rose-100 text-rose-900 border-rose-200",
};

export function OrderStatusBadge({ status }) {
  const styles =
    ORDER_STATUS_STYLES[status] || "bg-stone-100 text-stone-800 border-stone-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${styles}`}
    >
      {status}
    </span>
  );
}

export function DelayedBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-red-300 bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">
      Delayed (&gt;7d Shipped)
    </span>
  );
}

export function MultiTicketBadge({ count }) {
  return (
    <span className="inline-flex items-center rounded-full border border-orange-300 bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
      Multiple Open Tickets ({count})
    </span>
  );
}
