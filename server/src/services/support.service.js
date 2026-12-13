import {
  findCustomerContextByQuery,
  listTicketsWithContext,
  resolveTicketWithReply,
} from "../orders/orderRepository.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DELAY_THRESHOLD_DAYS = 7;
const REFERENCE_DATE = new Date(
  process.env.SUPPORT_REFERENCE_DATE || "2026-11-27T12:00:00Z"
);

function annotateOrder(order) {
  const createdMs = new Date(order.created_at).getTime();
  const daysSinceOrder = Number(
    Math.max(0, (REFERENCE_DATE.getTime() - createdMs) / MS_PER_DAY).toFixed(1)
  );
  const isDelayed = order.status === "shipped" && daysSinceOrder > DELAY_THRESHOLD_DAYS;

  return {
    ...order,
    daysSinceOrder,
    isDelayed,
  };
}

/**
 * Generate a status-aware suggested agent reply from the customer's latest order.
 */
export function buildSuggestedReply(ticket, latestOrder) {
  if (!latestOrder) {
    return (
      `Hi! Thanks for reaching out to Daily Brew regarding ticket ${ticket.ticket_id}. ` +
      `We could not locate an order automatically under this phone number—could you please confirm your Order ID (e.g. DB10231) so we can check right away?`
    );
  }

  const name = latestOrder.customer_name || "there";
  const orderId = latestOrder.order_id;
  const courier = latestOrder.courier;
  const awb = latestOrder.awb;

  switch (latestOrder.status) {
    case "packed":
      return (
        `Hi ${name}, thanks for checking in! Your order ${orderId} (${latestOrder.items}) is currently packed ` +
        `and queued for pickup with ${courier} (AWB: ${awb}). Orders dispatch within 1–2 business days, and tracking will update shortly.`
      );
    case "shipped":
      if (latestOrder.isDelayed) {
        return (
          `Hi ${name}, we sincerely apologize for the delay on order ${orderId} (${latestOrder.items}). ` +
          `It shipped via ${courier} (AWB: ${awb}) ${latestOrder.daysSinceOrder} days ago, which exceeds our usual 3–7 business day window. ` +
          `I am escalating this with ${courier} on priority right now and will share an update—or arrange a free replacement—within 24 hours.`
        );
      }
      return (
        `Hi ${name}, your order ${orderId} (${latestOrder.items}) is currently in transit via ${courier} (AWB: ${awb}). ` +
        `Standard delivery takes 3–7 business days depending on pin code, and it is moving within our expected delivery window.`
      );
    case "delivered":
      return (
        `Hi ${name}, tracking for order ${orderId} (${courier}, AWB: ${awb}) shows the shipment as delivered. ` +
        `If you haven't received it, please check with security/family members and let us know. If any bottle arrived damaged or leaking, reply with a photo within 48 hours for a free replacement.`
      );
    case "returned":
      return (
        `Hi ${name}, order ${orderId} (${latestOrder.items}) via ${courier} (AWB: ${awb}) was marked as returned to our warehouse. ` +
        `Please let us know whether you'd prefer a full refund (processed in 5–7 business days) or a free re-dispatch after confirming your address.`
      );
    default:
      return (
        `Hi ${name}, thank you for contacting Daily Brew support regarding order ${orderId}. ` +
        `Our team is reviewing your shipment status and will update you shortly.`
      );
  }
}

export async function searchCustomerOrders(query) {
  const { dataSource, customerPhone, orders, tickets } =
    await findCustomerContextByQuery(query);

  if (!customerPhone) {
    return {
      found: false,
      query,
      dataSource,
      customer: null,
      orders: [],
      tickets: [],
      flags: {
        isDelayed: false,
        hasMultipleOpenTickets: false,
        openTicketCount: 0,
        delayedOrderIds: [],
      },
    };
  }

  const annotatedOrders = orders.map(annotateOrder);
  const delayedOrderIds = annotatedOrders
    .filter((o) => o.isDelayed)
    .map((o) => o.order_id);
  const openTicketCount = tickets.filter((t) => t.status === "open").length;
  const primaryOrder = annotatedOrders[0];

  return {
    found: true,
    query,
    dataSource,
    customer: primaryOrder
      ? {
          name: primaryOrder.customer_name,
          phone: customerPhone,
          pincode: primaryOrder.pincode,
        }
      : {
          name: "Customer",
          phone: customerPhone,
          pincode: "",
        },
    orders: annotatedOrders,
    tickets,
    flags: {
      isDelayed: delayedOrderIds.length > 0,
      hasMultipleOpenTickets: openTicketCount > 1,
      openTicketCount,
      delayedOrderIds,
    },
  };
}

export async function getTicketsQueue(status = "open") {
  const { dataSource, tickets, ordersByPhone, openCountByPhone } =
    await listTicketsWithContext(status);

  const enrichedTickets = tickets.map((ticket) => {
    const customerOrders = ordersByPhone.get(ticket.customer_phone) || [];
    const annotatedOrders = customerOrders.map(annotateOrder);

    // Prefer the specific order linked on the ticket if present, else the newest order
    const linkedOrder = annotatedOrders.find((o) => o.order_id === ticket.order_id);
    const latestOrder = linkedOrder || annotatedOrders[0] || null;

    const openTicketCount = openCountByPhone.get(ticket.customer_phone) || 0;
    const isDelayed = annotatedOrders.some((o) => o.isDelayed);

    return {
      ...ticket,
      customer_name: latestOrder?.customer_name || "Customer",
      latestOrder,
      openTicketCount,
      hasMultipleOpenTickets: openTicketCount > 1,
      isDelayed,
      suggestedReply: buildSuggestedReply(ticket, latestOrder),
    };
  });

  return {
    dataSource,
    status,
    count: enrichedTickets.length,
    tickets: enrichedTickets,
  };
}

export async function replyAndResolveTicket(ticketId, reply) {
  const { dataSource, ticket } = await resolveTicketWithReply(ticketId, reply);
  if (!ticket) {
    const err = new Error(`Ticket '${ticketId}' not found.`);
    err.statusCode = 404;
    throw err;
  }

  return {
    dataSource,
    ticket,
  };
}
