import { useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Globe2, Home, RotateCw, Search, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function destinationFor(value: string) {
  const query = value.trim();
  if (!query) return "";
  try {
    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(query);
    const url = new URL(hasScheme ? query : `https://${query}`);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    return `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
  }
  return `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
}

export function BrowserPage() {
  const [address, setAddress] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [reloadCount, setReloadCount] = useState(0);
  const currentUrl = historyIndex >= 0 ? history[historyIndex] : "";

  function navigate(value: string) {
    const nextUrl = destinationFor(value);
    if (!nextUrl) return;
    setHistory((current) => [...current.slice(0, historyIndex + 1), nextUrl]);
    setHistoryIndex((current) => current + 1);
    setAddress(nextUrl);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(address);
  }

  function handleAddressKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229)) {
      event.preventDefault();
    }
  }

  function goBack() {
    if (historyIndex <= 0) return;
    const nextIndex = historyIndex - 1;
    setHistoryIndex(nextIndex);
    setAddress(history[nextIndex]);
  }

  function goForward() {
    if (historyIndex >= history.length - 1) return;
    const nextIndex = historyIndex + 1;
    setHistoryIndex(nextIndex);
    setAddress(history[nextIndex]);
  }

  function openExternal() {
    if (currentUrl) window.open(currentUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-border bg-card px-4 py-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
          <div>
            <p className="text-sm font-medium text-primary">Explore</p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">In-app browser</h1>
          </div>
          <form onSubmit={handleSubmit} className="flex min-w-0 items-center gap-2" role="search">
            <Button type="button" variant="ghost" size="icon" aria-label="Go back" onClick={goBack} disabled={historyIndex <= 0}>
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Go forward" onClick={goForward} disabled={historyIndex < 0 || historyIndex >= history.length - 1}>
              <ArrowRight aria-hidden="true" />
            </Button>
            <label htmlFor="browser-address" className="sr-only">Search or enter a web address</label>
            <div className="relative min-w-0 flex-1">
              <Globe2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="browser-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                onKeyDown={handleAddressKeyDown}
                placeholder="Search or enter a web address"
                autoComplete="url"
                className="h-10 rounded-full bg-muted/60 pl-9"
              />
            </div>
            <Button type="submit" size="icon" aria-label="Open address">
              <Search aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Reload page" onClick={() => setReloadCount((count) => count + 1)} disabled={!currentUrl}>
              <RotateCw aria-hidden="true" />
            </Button>
          </form>
        </div>
      </header>

      <main className="min-h-0 flex-1 bg-muted/20 p-3 sm:p-5">
        <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
          {currentUrl ? (
            <>
              <div className="flex min-w-0 items-center justify-between gap-3 border-b border-border px-4 py-2">
                <p className="min-w-0 truncate text-xs text-muted-foreground" title={currentUrl}>{currentUrl}</p>
                <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={openExternal}>
                  Open in new tab
                  <ExternalLink aria-hidden="true" />
                </Button>
              </div>
              <iframe
                key={`${currentUrl}:${reloadCount}`}
                title={`Web page: ${currentUrl}`}
                src={currentUrl}
                sandbox="allow-forms allow-scripts"
                referrerPolicy="no-referrer"
                className="min-h-0 flex-1 border-0 bg-background"
              />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <Card className="w-full max-w-lg rounded-3xl border-border/70 shadow-sm">
                <CardHeader className="items-center text-center">
                  <div className="mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Globe2 aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl">A quieter way to browse</CardTitle>
                  <CardDescription>Search the web or enter an HTTPS address above. Pages that allow framing can open right here.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <Alert>
                    <ShieldCheck aria-hidden="true" />
                    <AlertTitle>Sandboxed by default</AlertTitle>
                    <AlertDescription>Embedded pages cannot access Fagram credentials. Some sites block embedded viewing; use Open in new tab when that happens.</AlertDescription>
                  </Alert>
                  <Button type="button" variant="outline" onClick={() => navigate("https://duckduckgo.com/")}>
                    <Home aria-hidden="true" />
                    Open search home
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
