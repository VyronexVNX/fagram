import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowUp, Check, Clipboard, FileText, Languages, LoaderCircle, PenLine, RotateCcw, Sparkles, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { apiCredentials, apiUrl } from "@/lib/api";

type AssistantMode = "draft" | "improve" | "translate" | "summarize" | "ask";
type AssistantResult = { text: string; mode: AssistantMode };

const modes: { id: AssistantMode; label: string; description: string; icon: typeof PenLine; placeholder: string }[] = [
  { id: "draft", label: "Draft", description: "Start with a brief", icon: PenLine, placeholder: "What do you want to say? Add a few details and the tone you want…" },
  { id: "improve", label: "Improve", description: "Make it clearer", icon: WandSparkles, placeholder: "Paste a message you would like to refine…" },
  { id: "translate", label: "Translate", description: "Keep the meaning", icon: Languages, placeholder: "Paste the text you want to translate…" },
  { id: "summarize", label: "Summarize", description: "Get the main points", icon: FileText, placeholder: "Paste the text you would like summarized…" },
  { id: "ask", label: "Ask AI", description: "Get a thoughtful answer", icon: Sparkles, placeholder: "Ask a question or describe what you need help with…" },
];

const suggestions: Record<AssistantMode, string[]> = {
  draft: ["Write a friendly check-in", "Thank them for the help", "Invite them for coffee"],
  improve: ["Thanks for helping. I really appreciate it."],
  translate: ["Good morning. Thanks for your help."],
  summarize: ["The meeting is at 3 pm. Bring the report. We’ll review next steps."],
  ask: ["Help me phrase a difficult message", "Suggest a thoughtful reply", "Explain this simply"],
};

export function AiAssistantPage({ preview = false }: { preview?: boolean }) {
  const [mode, setMode] = useState<AssistantMode>("draft");
  const [prompt, setPrompt] = useState("");
  const [extra, setExtra] = useState("");
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const activeMode = modes.find((item) => item.id === mode)!;

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || pending || preview) return;

    setPending(true);
    setError(null);
    setResult(null);
    setCopied(false);
    try {
      const response = await fetch(apiUrl("/api/ai-assistant"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: apiCredentials(),
        body: JSON.stringify({ mode, prompt: cleanPrompt, extra }),
      });
      const data = await response.json() as { text?: unknown; error?: unknown };
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "The AI request could not be completed.");
      if (typeof data.text !== "string" || !data.text.trim()) throw new Error("The AI assistant did not return a response. Try again.");
      setResult({ text: data.text.trim(), mode });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The AI assistant is temporarily unavailable.");
    } finally {
      setPending(false);
    }
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not access the clipboard. Select the response text to copy it.");
    }
  }

  function resetWorkspace() {
    setPrompt("");
    setExtra("");
    setResult(null);
    setError(null);
    setCopied(false);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles aria-hidden="true" className="size-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">AI assistant</h1>
            <p className="truncate text-xs text-muted-foreground">A private space to find the right words</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={resetWorkspace} disabled={!prompt && !result && !error}>
          <RotateCcw data-icon="inline-start" aria-hidden="true" />
          New draft
        </Button>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <section className="flex flex-col gap-2" aria-labelledby="assistant-heading">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">Fagram AI</p>
            <h2 id="assistant-heading" className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">Make your words sound like you.</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">Draft a note, polish a message, translate a passage, or ask for a little help. Your chats are never read by the assistant.</p>
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="task-heading">
            <h3 id="task-heading" className="text-sm font-medium">What would you like to do?</h3>
            <ToggleGroup
              type="single"
              value={mode}
              onValueChange={(value) => { if (value) { setMode(value as AssistantMode); setError(null); } }}
              className="grid w-full grid-cols-2 gap-2 sm:grid-cols-5"
              aria-label="Choose an AI task"
            >
              {modes.map((item) => {
                const Icon = item.icon;
                return (
                  <ToggleGroupItem
                    key={item.id}
                    value={item.id}
                    aria-label={`${item.label}: ${item.description}`}
                    className="h-auto min-h-20 flex-col items-start justify-center gap-1 rounded-xl border border-border bg-card px-3 py-3 text-left text-foreground data-[state=on]:border-primary/40 data-[state=on]:bg-primary/5 data-[state=on]:text-foreground"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium"><Icon aria-hidden="true" className="size-4 text-primary" />{item.label}</span>
                    <span className="text-xs font-normal text-muted-foreground">{item.description}</span>
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </section>

          <Card className="overflow-hidden rounded-2xl border-border/80 shadow-sm">
            <CardHeader className="gap-1 border-b border-border/70 bg-muted/20 px-4 py-3 sm:px-5">
              <CardTitle className="text-sm">{activeMode.label} with AI</CardTitle>
              <CardDescription className="text-xs">Only the text you enter here is sent to the AI service.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
              <form onSubmit={generate} className="flex flex-col gap-3">
                <label htmlFor="ai-prompt" className="sr-only">{activeMode.label} prompt</label>
                <Textarea
                  id="ai-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder={activeMode.placeholder}
                  maxLength={2500}
                  rows={5}
                  disabled={preview || pending}
                  className="min-h-32 resize-y rounded-xl border-border bg-background text-sm leading-relaxed"
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    {mode === "translate" && (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="shrink-0">Translate to</span>
                        <input
                          value={extra}
                          onChange={(event) => setExtra(event.target.value)}
                          placeholder="e.g. Italian"
                          maxLength={120}
                          disabled={preview || pending}
                          className="min-w-0 border-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label="Translation language"
                        />
                      </label>
                    )}
                    {mode !== "translate" && (
                      <p className="text-xs text-muted-foreground">{prompt.length.toLocaleString()} / 2,500</p>
                    )}
                    {mode === "translate" && <p className="text-xs text-muted-foreground">{prompt.length.toLocaleString()} / 2,500 characters</p>}
                  </div>
                  {preview ? (
                    <Button asChild type="button" className="shrink-0 rounded-xl">
                      <Link to="/">Sign in to use AI</Link>
                    </Button>
                  ) : (
                    <Button type="submit" className="shrink-0 rounded-xl" disabled={!prompt.trim() || (mode === "translate" && !extra.trim()) || pending}>
                      {pending ? <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin" /> : <ArrowUp data-icon="inline-start" aria-hidden="true" />}
                      {pending ? "Thinking…" : "Generate"}
                    </Button>
                  )}
                </div>
              </form>

              {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}

              {!result && !pending && !preview && (
                <div className="flex flex-col gap-2 border-t border-border/70 pt-4">
                  <p className="text-xs font-medium text-muted-foreground">Try a starting point</p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions[mode].map((suggestion) => (
                      <Button key={suggestion} type="button" variant="outline" size="sm" className="h-8 rounded-full text-xs" onClick={() => setPrompt(suggestion)}>
                        {suggestion}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {pending && (
                <div role="status" aria-live="polite" className="flex items-center gap-2 border-t border-border/70 pt-4 text-sm text-muted-foreground">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-primary" />
                  Preparing your response…
                </div>
              )}

              {result && (
                <section aria-labelledby="ai-result-heading" className="flex flex-col gap-3 border-t border-border/70 pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 id="ai-result-heading" className="text-sm font-medium">Your response</h3>
                    <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-lg" onClick={() => void copyResult()}>
                      {copied ? <Check data-icon="inline-start" aria-hidden="true" /> : <Clipboard data-icon="inline-start" aria-hidden="true" />}
                      {copied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  <p className="whitespace-pre-wrap rounded-xl bg-muted/30 p-4 text-sm leading-relaxed">{result.text}</p>
                  <p className="text-xs text-muted-foreground">Review the response before using it. AI can make mistakes.</p>
                </section>
              )}
            </CardContent>
          </Card>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">AI responses are generated from your prompt only. Nothing is sent to Telegram unless you choose to copy it yourself.</p>
        </div>
      </main>
    </div>
  );
}
