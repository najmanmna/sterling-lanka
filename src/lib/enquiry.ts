import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { contact } from "@/lib/catalogue";

const Enquiry = z.object({
  mode: z.enum(["Export", "Import"]),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(200).optional().default(""),
  country: z.string().trim().max(100).optional().default(""),
  product: z.string().trim().min(1).max(200),
  qty: z.string().trim().max(200).optional().default(""),
  port: z.string().trim().max(200).optional().default(""),
  notes: z.string().trim().max(4000).optional().default(""),
  website: z.string().max(0).optional().default(""), // honeypot: bots fill it, people don't see it
});

export type EnquiryInput = z.input<typeof Enquiry>;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Sends the enquiry to the company inbox via Resend. The API key lives only in the
// RESEND_API_KEY environment variable (Lovable Secrets / hosting env), never in code.
export const sendEnquiry = createServerFn({ method: "POST" })
  .inputValidator((d: EnquiryInput) => Enquiry.parse(d))
  .handler(async ({ data }) => {
    const key = process.env["RESEND_API_KEY"];
    if (!key) throw new Error("Email is not configured");
    const from = process.env["RESEND_FROM"] ?? "Sterling Lanka Impex <enquiries@sterlinglankaimpex.com>";
    const to = process.env["ENQUIRY_TO"] ?? contact.email;

    const rows: [string, string][] = [
      ["Type", data.mode],
      ["Name", data.name],
      ["Email", data.email],
      ["Company", data.company],
      ["Country", data.country],
      ["Product", data.product],
      ["Quantity", data.qty],
      ["Destination port", data.port],
      ["Grade, packaging, timing", data.notes],
    ];
    const filled = rows.filter(([, v]) => v);
    const text = filled.map(([k, v]) => `${k}: ${v}`).join("\n");
    const html = `<table cellpadding="6" style="font-family:sans-serif;font-size:14px">${filled
      .map(([k, v]) => `<tr><td style="color:#666;vertical-align:top">${esc(k)}</td><td style="white-space:pre-wrap">${esc(v)}</td></tr>`)
      .join("")}</table>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: data.email,
        subject: `${data.mode} enquiry · ${data.product} · ${data.name}`,
        text,
        html,
      }),
    });
    if (!res.ok) {
      console.error("Resend error", res.status, await res.text());
      throw new Error("Could not send enquiry");
    }
    return { ok: true };
  });
