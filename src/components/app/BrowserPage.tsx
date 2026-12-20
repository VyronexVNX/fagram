import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Globe2, Home, RotateCw, Search, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiCredentials, apiUrl } from "@/lib/api";

type SearchProvider = "brave" | "google";
type BrowserEntry =
  | { kind: "page"; value: string }
  | { kind: "search"; value: string; provider: SearchProvider };
type SearchResult = { title: string; url: string; snippet: string };

function destinationFor(value: string) {
  const query = value.trim();
  if (!query) return "";
  const looksLikeAddress = /^https?:\/\//i.test(query)
    || /^(?:localhost(?::\d+)?|(?:[\da-z-]+\.)+[a-z]{2,})(?::\d+)?(?:[/?#].*)?$/i.test(query);
  if (!looksLikeAddress) return "";

  try {
    const url = new URL(/^https?:\/\//i.test(query) ? query : `https://${query}`);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return url.toString();
    }
  } catch {
    return "";
  }
  return "";
}

function isSearchResult(value: unknown): value is SearchResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  if (typeof result.title !== "string" || typeof result.url !== "string" || typeof result.snippet !== "string") return false;
  try {
    const url = new URL(result.url);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function providerLabel(provider: SearchProvider) {
  return provider === "brave" ? "Brave Search" : "Google Custom Search";
}

export function BrowserPage() {
  const [address, setAddress] = useState("");
  const [provider, setProvider] = useState<SearchProvider>("brave");
  const [history, setHistory] = useState<BrowserEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [reloadCount, setReloadCount] = useState(0);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchRequestId = useRef(0);
  const currentEntry = historyIndex >= 0 ? history[historyIndex] : undefined;
  const currentUrl = currentEntry?.kind === "page" ? currentEntry.value : "";

  async function openEntry(entry: BrowserEntry, addToHistory: boolean) {
    if (!entry.value.trim()) return;
    if (addToHistory) {
      const nextHistory = [...history.slice(0, historyIndex + 1), entry];
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
    }
    setAddress(entry.value);

    const requestId = ++searchRequestId.current;
    if (entry.kind === "page") {
      setResults([]);
      setSearchError("");
      setSearchLoading(false);
      return;
    }

    setProvider(entry.provider);
    setResults([]);
    setSearchError("");
    setSearchLoading(true);
    try {
      const params = new URLSearchParams({ q: entry.value, provider: entry.provider });
      const response = await fetch(apiUrl(`/api/browser-search?${params.toString()}`), {
        headers: { Accept: "application/json" },
        credentials: apiCredentials(),
      });
      const payload: unknown = await response.json().catch(() => null);
      const data = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Search could not be completed.");
      }
      if (requestId !== searchRequestId.current) return;
      setResults(Array.isArray(data.results) ? data.results.filter(isSearchResult) : []);
    } catch (error) {
      if (requestId === searchRequestId.current) {
        setSearchError(error instanceof Error ? error.message : "Search could not be completed.");
      }
    } finally {
      if (requestId === searchRequestId.current) setSearchLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = address.trim();
    if (!value) return;
    const destination = destinationFor(value);
    if (destination) {
      void openEntry({ kind: "page", value: destination }, true);
    } else {
      void openEntry({ kind: "search", value, provider }, true);
    }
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
    void openEntry(history[nextIndex], false);
  }

  function goForward() {
    if (historyIndex >= history.length - 1) return;
    const nextIndex = historyIndex + 1;
    setHistoryIndex(nextIndex);
    void openEntry(history[nextIndex], false);
  }

  function reloadCurrent() {
    if (!currentEntry) return;
    if (currentEntry.kind === "page") setReloadCount((count) => count + 1);
    else void openEntry(currentEntry, false);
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
          <form onSubmit={handleSubmit} className="flex min-w-0 flex-wrap items-center gap-2" role="search">
            <Button type="button" variant="ghost" size="icon" aria-label="Go back" onClick={goBack} disabled={historyIndex <= 0}>
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Go forward" onClick={goForward} disabled={historyIndex < 0 || historyIndex >= history.length - 1}>
              <ArrowRight aria-hidden="true" />
            </Button>
            <label htmlFor="browser-address" className="sr-only">Search or enter a web address</label>
            <div className="relative min-w-[12rem] flex-1">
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
            <label htmlFor="browser-search-provider" className="sr-only">Search provider</label>
            <select
              id="browser-search-provider"
              value={provider}
              onChange={(event) => setProvider(event.target.value as SearchProvider)}
              className="h-10 rounded-full border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="brave">Brave</option>
              <option value="google">Google CSE</option>
            </select>
            <Button type="submit" size="icon" aria-label="Search or open address">
              <Search aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={currentEntry?.kind === "search" ? "Repeat search" : "Reload page"} onClick={reloadCurrent} disabled={!currentEntry}>
              <RotateCw aria-hidden="true" />
            </Button>
          </form>
        </div>
      </header>

      <main className="min-h-0 flex-1 bg-background p-3 sm:p-5">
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
          ) : currentEntry?.kind === "search" ? (
            <section className="min-h-0 flex-1 overflow-y-auto" aria-labelledby="browser-results-heading" aria-live="polite">
              <div className="border-b border-border px-5 py-4 sm:px-7">
                <p className="text-xs font-medium uppercase tracking-wide text-primary">{providerLabel(currentEntry.provider)}</p>
                <h2 id="browser-results-heading" className="mt-1 text-lg font-semibold">Results for &ldquo;{currentEntry.value}&rdquo;</h2>
              </div>
              {searchLoading ? (
                <p className="px-5 py-8 text-sm text-muted-foreground sm:px-7">Searching the web&hellip;</p>
              ) : searchError ? (
                <div className="p-5 sm:p-7">
                  <Alert variant="destructive">
                    <AlertTitle>Search unavailable</AlertTitle>
                    <AlertDescription>{searchError}</AlertDescription>
                  </Alert>
                </div>
              ) : results.length ? (
                <ul className="divide-y divide-border">
                  {results.map((result) => (
                    <li key={result.url}>
                      <a
                        href={result.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block px-5 py-4 outline-none transition-colors hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-7"
                      >
                        <span className="block text-base font-medium text-primary">{result.title}</span>
                        <span className="mt-1 block truncate text-xs text-muted-foreground">{result.url}</span>
                        {result.snippet && <span className="mt-2 block text-sm leading-6 text-foreground/80">{result.snippet}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-8 text-sm text-muted-foreground sm:px-7">No results found. Try another search.</p>
              )}
            </section>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <Card className="w-full max-w-lg rounded-3xl border-border/70 shadow-sm">
                <CardHeader className="items-center text-center">
                  <div className="mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Globe2 aria-hidden="true" />
                  </div>
                  <CardTitle className="text-xl">A quieter way to browse</CardTitle>
                  <CardDescription>Search with Brave or Google Custom Search, or enter an HTTPS address. Pages that allow framing can open right here.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <Alert>
                    <ShieldCheck aria-hidden="true" />
                    <AlertTitle>Sandboxed by default</AlertTitle>
                    <AlertDescription>Embedded pages cannot access Fagram credentials. Some sites block embedded viewing; use Open in new tab when that happens.</AlertDescription>
                  </Alert>
                  <Button type="button" variant="outline" onClick={() => void openEntry({ kind: "page", value: "https://search.brave.com/" }, true)}>
                    <Home aria-hidden="true" />
                    Open Brave Search home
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
