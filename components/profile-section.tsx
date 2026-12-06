"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { User, Lock, Plus, Trash2, Code2, List } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Profile, ProfilePolicy, UpdateProfileInput } from "@/lib/auth0-myaccount"

interface ProfileSectionProps {
  profile: Profile | null
  error?: string | null
}

type EditableFieldKey = "given_name" | "family_name" | "name" | "nickname" | "picture"

const EDITABLE_FIELDS: Array<{
  key: EditableFieldKey
  label: string
  placeholder: string
  type?: string
}> = [
  { key: "given_name", label: "First name", placeholder: "Jane" },
  { key: "family_name", label: "Last name", placeholder: "Doe" },
  { key: "name", label: "Display name", placeholder: "Jane Doe" },
  { key: "nickname", label: "Nickname", placeholder: "jane" },
  { key: "picture", label: "Avatar URL", placeholder: "https://…", type: "url" },
]

function isReadOnly(policy: ProfilePolicy | undefined, field: string): boolean {
  return policy?.[field]?.access === "read_only"
}

function readOnlyReason(policy: ProfilePolicy | undefined, field: string): string | undefined {
  const entry = policy?.[field]
  if (!entry || entry.access !== "read_only") return undefined
  if (entry.reason) return entry.reason
  if (entry.source === "idp") return "Managed by identity provider"
  if (entry.source === "system") return "System managed"
  return "Read-only"
}

interface AttributeRow {
  id: string
  key: string
  value: string
}

function attributesToRows(attrs: Record<string, unknown> | undefined): AttributeRow[] {
  if (!attrs) return []
  return Object.entries(attrs).map(([key, value], idx) => ({
    id: `row-${idx}-${key}`,
    key,
    value: typeof value === "string" ? value : JSON.stringify(value),
  }))
}

function parseRowValue(raw: string): unknown {
  const trimmed = raw.trim()
  if (trimmed === "") return ""
  if (
    trimmed === "true" ||
    trimmed === "false" ||
    trimmed === "null" ||
    /^-?\d+(\.\d+)?$/.test(trimmed) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return raw
    }
  }
  return raw
}

function rowsToAttributes(rows: AttributeRow[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const row of rows) {
    const k = row.key.trim()
    if (!k) continue
    out[k] = parseRowValue(row.value)
  }
  return out
}

function initialValues(profile: Profile | null): Record<EditableFieldKey, string> {
  return {
    given_name: profile?.given_name ?? "",
    family_name: profile?.family_name ?? "",
    name: profile?.name ?? "",
    nickname: profile?.nickname ?? "",
    picture: profile?.picture ?? "",
  }
}

export function ProfileSection({ profile: initialProfile, error }: ProfileSectionProps) {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(initialProfile)
  const [values, setValues] = useState<Record<EditableFieldKey, string>>(() =>
    initialValues(initialProfile),
  )

  const [attrRows, setAttrRows] = useState<AttributeRow[]>(() =>
    attributesToRows(initialProfile?.attributes),
  )
  const [rawJsonMode, setRawJsonMode] = useState(false)
  const [rawJsonText, setRawJsonText] = useState(() =>
    JSON.stringify(initialProfile?.attributes ?? {}, null, 2),
  )
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const policy = profile?.profile_policy
  const attributesLocked = isReadOnly(policy, "attributes")

  function switchToRawJson() {
    setRawJsonText(JSON.stringify(rowsToAttributes(attrRows), null, 2))
    setJsonError(null)
    setRawJsonMode(true)
  }

  function switchToRowMode() {
    try {
      const parsed = JSON.parse(rawJsonText || "{}")
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setJsonError("Attributes must be a JSON object")
        return
      }
      setAttrRows(attributesToRows(parsed as Record<string, unknown>))
      setJsonError(null)
      setRawJsonMode(false)
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON")
    }
  }

  function addAttrRow() {
    setAttrRows((prev) => [
      ...prev,
      { id: `row-${Date.now()}-${Math.random()}`, key: "", value: "" },
    ])
  }

  function updateAttrRow(id: string, field: "key" | "value", val: string) {
    setAttrRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: val } : r)))
  }

  function removeAttrRow(id: string) {
    setAttrRows((prev) => prev.filter((r) => r.id !== id))
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setJsonError(null)

    const payload: UpdateProfileInput = {}
    for (const field of EDITABLE_FIELDS) {
      if (isReadOnly(policy, field.key)) continue
      const current = values[field.key].trim()
      const previous = (profile?.[field.key] ?? "").trim()
      if (current !== previous && current !== "") {
        payload[field.key] = current
      }
    }

    if (!attributesLocked) {
      let nextAttrs: Record<string, unknown>
      if (rawJsonMode) {
        try {
          const parsed = JSON.parse(rawJsonText || "{}")
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            setJsonError("Attributes must be a JSON object")
            return
          }
          nextAttrs = parsed as Record<string, unknown>
        } catch (err) {
          setJsonError(err instanceof Error ? err.message : "Invalid JSON")
          return
        }
      } else {
        nextAttrs = rowsToAttributes(attrRows)
      }

      const prevAttrsJson = JSON.stringify(profile?.attributes ?? {})
      const nextAttrsJson = JSON.stringify(nextAttrs)
      if (nextAttrsJson !== prevAttrsJson) {
        payload.attributes = nextAttrs
      }
    }

    if (Object.keys(payload).length === 0) {
      toast.info("No profile changes to save")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const body = (await res.json().catch(() => ({}))) as { data?: Profile; error?: string }
      if (!res.ok || !body.data) {
        throw new Error(body.error || `Failed to update profile (${res.status})`)
      }
      setProfile(body.data)
      setValues(initialValues(body.data))
      setAttrRows(attributesToRows(body.data.attributes))
      setRawJsonText(JSON.stringify(body.data.attributes ?? {}, null, 2))
      toast.success("Profile updated")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update profile")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section>
      <div className="flex items-center gap-2 mb-4">
        <User className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-xl font-bold text-foreground">Profile</h2>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">
            We couldn&apos;t load your profile from the Auth0 My Account API.
          </p>
          <p className="mt-2 text-xs text-muted-foreground font-mono break-words">{error}</p>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-card border border-border rounded-lg p-6 space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {EDITABLE_FIELDS.map((field) => {
              const locked = isReadOnly(policy, field.key)
              const reason = readOnlyReason(policy, field.key)
              return (
                <div
                  key={field.key}
                  className={field.key === "picture" ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`profile-${field.key}`}>{field.label}</Label>
                    {locked && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                        title={reason}
                      >
                        <Lock className="h-3 w-3" />
                        {reason}
                      </span>
                    )}
                  </div>
                  <Input
                    id={`profile-${field.key}`}
                    type={field.type ?? "text"}
                    value={values[field.key]}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    disabled={locked || saving}
                  />
                </div>
              )
            })}
          </div>

          {(profile?.email || profile?.phone_number || profile?.username) && (
            <div className="pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {profile?.email && (
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="font-medium break-all">
                    {profile.email}{" "}
                    {profile.email_verified && (
                      <span className="text-xs text-emerald-600 font-normal">(verified)</span>
                    )}
                  </p>
                </div>
              )}
              {profile?.phone_number && (
                <div>
                  <p className="text-xs text-muted-foreground">Phone</p>
                  <p className="font-medium break-all">
                    {profile.phone_number}{" "}
                    {profile.phone_verified && (
                      <span className="text-xs text-emerald-600 font-normal">(verified)</span>
                    )}
                  </p>
                </div>
              )}
              {profile?.username && (
                <div>
                  <p className="text-xs text-muted-foreground">Username</p>
                  <p className="font-medium break-all">{profile.username}</p>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-border space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Custom attributes</h3>
                <p className="text-xs text-muted-foreground">
                  Stored on your Auth0 profile via My Account API attributes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!rawJsonMode && !attributesLocked && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addAttrRow}
                    disabled={saving}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add attribute
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={rawJsonMode ? switchToRowMode : switchToRawJson}
                  disabled={saving}
                >
                  {rawJsonMode ? (
                    <>
                      <List className="h-3.5 w-3.5 mr-1" />
                      Key/Value view
                    </>
                  ) : (
                    <>
                      <Code2 className="h-3.5 w-3.5 mr-1" />
                      Raw JSON
                    </>
                  )}
                </Button>
              </div>
            </div>

            {rawJsonMode ? (
              <div className="space-y-1.5">
                <textarea
                  value={rawJsonText}
                  onChange={(e) => setRawJsonText(e.target.value)}
                  disabled={attributesLocked || saving}
                  rows={6}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {jsonError && <p className="text-xs text-destructive">{jsonError}</p>}
              </div>
            ) : attrRows.length === 0 ? (
              <p className="text-xs text-muted-foreground">No custom attributes set.</p>
            ) : (
              <div className="space-y-2">
                {attrRows.map((row) => (
                  <div key={row.id} className="flex items-center gap-2">
                    <Input
                      placeholder="Key"
                      value={row.key}
                      onChange={(e) => updateAttrRow(row.id, "key", e.target.value)}
                      disabled={attributesLocked || saving}
                      className="flex-1"
                    />
                    <Input
                      placeholder="Value"
                      value={row.value}
                      onChange={(e) => updateAttrRow(row.id, "value", e.target.value)}
                      disabled={attributesLocked || saving}
                      className="flex-1"
                    />
                    {!attributesLocked && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeAttrRow(row.id)}
                        disabled={saving}
                        aria-label="Remove attribute"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={saving}>
              {saving && <Spinner className="h-4 w-4 mr-2" />}
              Save profile
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
