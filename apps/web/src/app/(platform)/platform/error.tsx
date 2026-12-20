"use client"
import { Button } from "@/components/ui/button";
import React from "react"
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <div role="alert" className="border border-[var(--danger)] bg-[var(--panel)] p-6"><h2 className="font-bold">Platform console unavailable</h2><p className="mt-2 text-sm text-[var(--muted-foreground)]">The page failed without exposing server details.</p><Button className="mt-4 underline" onClick={reset}>Try again</Button></div> }
