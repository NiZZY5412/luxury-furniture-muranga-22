import { useEffect, useRef, useState } from "react";
import { BellRing, ExternalLink, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import "../styles/admin-notifications.css";

export default function AdminNotificationToasts({ user }) {
  const [notifications, setNotifications] = useState([]);
  const seenIds = useRef(new Set());

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    const addNotification = (notification) => {
      if (!notification?.id || seenIds.current.has(notification.id)) return;
      seenIds.current.add(notification.id);
      setNotifications((current) => [...current, notification]);
    };

    const loadUnread = async () => {
      const { data, error } = await supabase
        .from("admin_notifications")
        .select("id, notification_type, title, message, order_id, created_at")
        .eq("is_read", false)
        .order("created_at", { ascending: false })
        .limit(3);

      if (error) {
        console.error("Unable to load admin notifications:", error.message);
        return;
      }

      if (active) (data || []).reverse().forEach(addNotification);
    };

    const channel = supabase
      .channel(`admin-notifications-${user.id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "admin_notifications",
      }, (payload) => addNotification(payload.new))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") loadUnread();
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [user]);

  const current = notifications[0];

  useEffect(() => {
    if (!current) return undefined;
    const timeout = window.setTimeout(() => dismiss(current.id), 12000);
    return () => window.clearTimeout(timeout);
  }, [current?.id]);

  const dismiss = async (id) => {
    setNotifications((currentItems) => currentItems.filter((item) => item.id !== id));
    const { error } = await supabase
      .from("admin_notifications")
      .update({ is_read: true })
      .eq("id", id);
    if (error) console.error("Unable to dismiss admin notification:", error.message);
  };

  const reviewOrder = async (id) => {
    await dismiss(id);
    window.location.assign("/admin/orders");
  };

  if (!current) return null;

  return (
    <aside className="admin-toast-stack" aria-live="polite" aria-label="Admin notifications">
      <article className="admin-toast">
        <span className={`admin-toast-icon ${current.notification_type}`}><BellRing size={19} /></span>
        <div className="admin-toast-copy">
          <strong>{current.title}</strong>
          <p>{current.message}</p>
          {current.notification_type === "customer_order" && (
            <button type="button" className="admin-toast-review" onClick={() => reviewOrder(current.id)}>
              Review order <ExternalLink size={13} />
            </button>
          )}
        </div>
        <button type="button" className="admin-toast-close" onClick={() => dismiss(current.id)} aria-label="Dismiss notification">
          <X size={17} />
        </button>
      </article>
    </aside>
  );
}
