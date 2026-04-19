import { addPropertyControls, ControlType } from "framer"
import { useState } from "react"

interface Props {
    endpoint: string
    leadSource: string
    successMessage: string
    buttonLabel: string
}

type Status = "idle" | "submitting" | "success" | "error"

export default function LeadForm(props: Props) {
    const { endpoint, leadSource, successMessage, buttonLabel } = props
    const [status, setStatus] = useState<Status>("idle")
    const [errorMsg, setErrorMsg] = useState("")

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)

        if (data.get("website")) return

        setStatus("submitting")
        setErrorMsg("")

        try {
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    FirstName: data.get("firstName"),
                    LastName: data.get("lastName"),
                    Email: data.get("email"),
                    Phone: data.get("phone"),
                    Company: data.get("company"),
                    Comments__c: data.get("message"),
                    LeadSource: leadSource,
                    HowDidYouHearAboutUs__c: data.get("howDidYouHear") || undefined,
                    MarketingOptIn__c: data.get("marketingOptIn") ? "Yes" : "No",
                }),
            })

            if (!res.ok) {
                const body = await res.json().catch(() => ({}))
                throw new Error(body.error || `Request failed (${res.status})`)
            }

            setStatus("success")
            form.reset()
        } catch (err) {
            setStatus("error")
            setErrorMsg(err instanceof Error ? err.message : "Something went wrong")
        }
    }

    if (status === "success") {
        return <div style={styles.success}>{successMessage}</div>
    }

    return (
        <form onSubmit={handleSubmit} style={styles.form}>
            <input
                style={styles.honeypot}
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
            />
            <div style={styles.row}>
                <input name="firstName" placeholder="First name" style={styles.input} />
                <input name="lastName" placeholder="Last name" required style={styles.input} />
            </div>
            <input name="email" type="email" placeholder="Email" required style={styles.input} />
            <input
                name="phone"
                type="tel"
                inputMode="tel"
                pattern="[0-9+\s\-()]*"
                placeholder="Phone"
                style={styles.input}
            />
            <input name="company" placeholder="Company" style={styles.input} />
            <textarea
                name="message"
                placeholder="Message"
                required
                rows={4}
                style={styles.textarea}
            />
            <select name="howDidYouHear" defaultValue="" required style={styles.input}>
                <option value="" disabled>
                    How did you hear about us?
                </option>
                <option value="Online search">Online search</option>
                <option value="Online Ad">Online ad</option>
                <option value="Referral">Referral</option>
                <option value="Social Media">Social media</option>
                <option value="Event">Event</option>
                <option value="External Platform">External platform</option>
                <option value="Other">Other</option>
            </select>
            <label style={styles.optInLabel}>
                <input type="checkbox" name="marketingOptIn" style={styles.checkbox} />
                <span>I agree to receive marketing communications.</span>
            </label>
            <button type="submit" disabled={status === "submitting"} style={styles.button}>
                {status === "submitting" ? "Sending..." : buttonLabel}
            </button>
            {status === "error" && <div style={styles.error}>{errorMsg}</div>}
        </form>
    )
}

LeadForm.defaultProps = {
    endpoint: "https://salesforce-lead-proxy.aloksinghjsr.workers.dev",
    leadSource: "Search",
    successMessage: "Thanks — we'll be in touch shortly.",
    buttonLabel: "Submit",
}

addPropertyControls(LeadForm, {
    endpoint: { type: ControlType.String, title: "Worker URL" },
    leadSource: {
        type: ControlType.Enum,
        title: "Lead Source",
        options: [
            "Search",
            "Traditional Marketing",
            "Referral",
            "Social Media",
            "Events & Conferences",
            "FDI Business Development",
            "LinkedIn",
            "Other",
        ],
    },
    successMessage: { type: ControlType.String, title: "Success Message" },
    buttonLabel: { type: ControlType.String, title: "Button Label" },
})

const styles: Record<string, React.CSSProperties> = {
    form: {
        display: "flex",
        flexDirection: "column",
        gap: 12,
        width: "100%",
        fontFamily: "inherit",
    },
    row: { display: "flex", gap: 12 },
    input: {
        flex: 1,
        padding: "12px 14px",
        borderRadius: 8,
        border: "1px solid #d0d5dd",
        fontSize: 15,
        outline: "none",
        background: "#fff",
    },
    textarea: {
        padding: "12px 14px",
        borderRadius: 8,
        border: "1px solid #d0d5dd",
        fontSize: 15,
        outline: "none",
        resize: "vertical",
        fontFamily: "inherit",
        background: "#fff",
    },
    button: {
        padding: "12px 18px",
        borderRadius: 8,
        border: "none",
        background: "#111",
        color: "#fff",
        fontSize: 15,
        fontWeight: 600,
        cursor: "pointer",
    },
    success: {
        padding: 16,
        borderRadius: 8,
        background: "#ecfdf3",
        color: "#027a48",
        fontSize: 15,
    },
    error: {
        color: "#b42318",
        fontSize: 14,
    },
    honeypot: {
        position: "absolute",
        left: "-9999px",
        width: 1,
        height: 1,
        opacity: 0,
    },
    optInLabel: {
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        fontSize: 14,
        color: "#344054",
        lineHeight: 1.4,
    },
    checkbox: {
        marginTop: 3,
        width: 16,
        height: 16,
        flexShrink: 0,
    },
}
