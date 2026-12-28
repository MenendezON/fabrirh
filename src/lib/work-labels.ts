export function workLabels(fr: boolean): Record<string, string> {
  return fr
    ? {
        sending: "En attente d’envoi",
        running: "En exécution",
        confirmed: "Service fait confirmé",
        closed: "Clôturée",
        cancelled: "Annulée",
        cancel_pending: "Annulation à valider",
        take: "Prise en charge",
        confirm: "Confirmer le service fait",
        close: "Clôturer",
        cancel: "Demander l’annulation",
        accept_cancel: "Accepter l’annulation",
        deny_cancel: "Refuser l’annulation",
        attendance: "Présences",
        transmit: "Bon transmis",
        cancel_sent: "Annulation transmise",
      }
    : {
        sending: "Queued for delivery",
        running: "In progress",
        confirmed: "Service confirmed",
        closed: "Closed",
        cancelled: "Cancelled",
        cancel_pending: "Cancellation pending",
        take: "Take ownership",
        confirm: "Confirm service",
        close: "Close",
        cancel: "Request cancellation",
        accept_cancel: "Approve cancellation",
        deny_cancel: "Decline cancellation",
        attendance: "Attendance",
        transmit: "Order sent",
        cancel_sent: "Cancellation sent",
      };
}
