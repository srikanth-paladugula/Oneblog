// src/pages/SettingsPage.tsx — Configure application settings
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Save, Loader2, Trash2, FlaskConical, Eye, EyeOff, Sparkles, Plus, X, Settings2 } from "lucide-react";
import {
  useSettings,
  useUpdateSettings,
  useModelProviders,
  useSummarizationKey,
  useSetSummarizationKey,
  useTestApiKey,
  useSummarizationPrompt,
  useSetSummarizationPrompt,
  useSetModelProviders,
} from "@/hooks/use-settings";
import { useAuth } from "@/hooks/use-auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const updateMut = useUpdateSettings();
  const { user, isAdmin, deleteAccount } = useAuth();
  const navigate = useNavigate();

  const [postLimit, setPostLimit] = useState(20);
  const [interval, setInterval_] = useState(30);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Sync local state when remote settings load
  useEffect(() => {
    if (settings) {
      setPostLimit(settings.postLimitDefault);
      setInterval_(settings.scrapeIntervalMinutes);
    }
  }, [settings]);

  const handleSave = () => {
    updateMut.mutate({
      postLimitDefault: postLimit,
      scrapeIntervalMinutes: interval,
    });
  };

  if (isLoading) {
    return <div className="py-20 text-center text-muted-foreground">Loading settings…</div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="pt-1 text-xs text-muted-foreground">Configure blog aggregation behaviour.</p>
      </div>

      {/* ── Scraping Configuration (admin only) ──────── */}
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Scraping Configuration</CardTitle>
            <CardDescription>
              Control how many posts to fetch and how often blogs are refreshed.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="postLimit" className="text-sm font-medium">
                Posts per blog (limit)
              </label>
              <Input
                id="postLimit"
                type="number"
                min={1}
                max={100}
                value={postLimit}
                onChange={(e) => setPostLimit(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Maximum number of posts to store per tracked blog.
              </p>
            </div>

            <Separator />

            <div className="space-y-2">
              <label htmlFor="interval" className="text-sm font-medium">
                Refresh interval (minutes)
              </label>
              <Input
                id="interval"
                type="number"
                min={5}
                max={1440}
                value={interval}
                onChange={(e) => setInterval_(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                How frequently the background job checks for new posts.
              </p>
            </div>
          </CardContent>

          <CardFooter>
            <Button onClick={handleSave} disabled={updateMut.isPending}>
              {updateMut.isPending ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1 h-4 w-4" />
              )}
              Save Settings
            </Button>
            {updateMut.isSuccess && (
              <span className="ml-3 text-sm text-green-500" role="status" aria-live="polite">Saved!</span>
            )}
          </CardFooter>
        </Card>
      )}

      {/* ── Model Providers (admin only) ──────────────── */}
      {isAdmin && <ModelProvidersCard />}

      {/* ── Summarization Settings ────────────────────── */}
      <SummarizationKeyCard />

      {/* ── Summarization Prompt ──────────────────────── */}
      <SummarizationPromptCard />

      {/* ── Delete Account ───────────────────────────── */}
      <Card className="border-destructive/30 dark:border-destructive/20">
        <CardHeader>
          <CardTitle className="text-base text-destructive">Danger Zone</CardTitle>
          <CardDescription>
            Permanently delete your account and all associated data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Dialog open={deleteOpen} onOpenChange={(open) => {
            setDeleteOpen(open);
            if (!open) {
              setConfirmText("");
              setDeletePassword("");
              setDeleteError("");
            }
          }}>
            <DialogTrigger asChild>
              <Button variant="destructive" className="gap-2">
                <Trash2 className="h-4 w-4" />
                Delete Account
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete your account?</DialogTitle>
                <DialogDescription>
                  This action is <strong>permanent and irreversible</strong>. All your
                  blogs, posts, and settings will be permanently deleted.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                {user?.provider === "LOCAL" && (
                  <div className="space-y-1">
                    <label htmlFor="deletePassword" className="text-sm font-medium">
                      Confirm your password
                    </label>
                    <Input
                      id="deletePassword"
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Enter your password"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label htmlFor="confirmDelete" className="text-sm font-medium">
                    Type <strong>DELETE</strong> to confirm
                  </label>
                  <Input
                    id="confirmDelete"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                {deleteError && (
                  <p className="text-sm text-destructive" role="alert" aria-live="assertive">{deleteError}</p>
                )}
              </div>

              <DialogFooter>
                <Button
                  variant="destructive"
                  disabled={
                    confirmText !== "DELETE" ||
                    (user?.provider === "LOCAL" && !deletePassword) ||
                    deleting
                  }
                  onClick={async () => {
                    setDeleting(true);
                    setDeleteError("");
                    try {
                      await deleteAccount({
                        confirm: confirmText,
                        password: deletePassword || undefined,
                      });
                      navigate("/login", { replace: true });
                    } catch (err: unknown) {
                      setDeleteError(
                        err instanceof Error ? err.message : "Deletion failed"
                      );
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Delete my account
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  Summarization Key Card
// ═══════════════════════════════════════════════════════════

function SummarizationKeyCard() {
  const { data: providers } = useModelProviders();
  const { data: keyConfig, isLoading } = useSummarizationKey();
  const setKeyMut = useSetSummarizationKey();
  const testMut = useTestApiKey();

  const [editing, setEditing] = useState(false);
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const selectedProvider = providers?.find((p) => p.id === provider);
  const isCustomEndpoint = selectedProvider?.customEndpoint === true;
  const hasExistingKey = keyConfig?.configured;

  // When entering edit mode with existing config, pre-fill provider/model
  const startEditing = () => {
    if (keyConfig?.configured) {
      setProvider(keyConfig.provider ?? "");
      setModel(keyConfig.model ?? "");
      setEndpointUrl(keyConfig.endpointUrl ?? "");
    }
    setApiKey("");
    setTestResult(null);
    setEditing(true);
  };

  const handleTest = () => {
    if (!provider || !model || !apiKey) return;
    if (isCustomEndpoint && !endpointUrl) return;
    setTestResult(null);
    testMut.mutate(
      { provider, model, apiKey, ...(isCustomEndpoint ? { endpointUrl } : {}) },
      { onSuccess: (res) => setTestResult(res) }
    );
  };

  const handleSave = () => {
    if (!provider || !model || !apiKey) return;
    if (isCustomEndpoint && !endpointUrl) return;
    setKeyMut.mutate(
      { provider, model, apiKey, ...(isCustomEndpoint ? { endpointUrl } : {}) },
      {
        onSuccess: () => {
          setEditing(false);
          setApiKey("");
          setTestResult(null);
        },
      }
    );
  };

  if (isLoading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4" />
          Summarization Settings
        </CardTitle>
        <CardDescription>
          Configure your LLM API key for AI-powered post summaries.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {hasExistingKey && !editing ? (
          /* ── Display mode ──────────────────────────── */
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Provider</p>
                <p className="font-medium capitalize">{keyConfig.provider}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Model</p>
                <p className="font-medium">{keyConfig.model}</p>
              </div>
              <div>
                <p className="text-muted-foreground">API Key</p>
                <p className="font-mono font-medium">{keyConfig.maskedApiKey}</p>
              </div>
            </div>
            {keyConfig.endpointUrl && (
              <div className="text-sm">
                <p className="text-muted-foreground">Endpoint URL</p>
                <p className="font-mono font-medium text-xs break-all">{keyConfig.endpointUrl}</p>
              </div>
            )}
            <Button variant="outline" size="sm" onClick={startEditing}>
              Edit Key
            </Button>
          </div>
        ) : (
          /* ── Edit mode ─────────────────────────────── */
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="provider" className="text-sm font-medium">Model Provider</label>
              <select
                id="provider"
                value={provider}
                onChange={(e) => {
                  setProvider(e.target.value);
                  setModel("");
                  setEndpointUrl("");
                  setTestResult(null);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Select a provider…</option>
                {providers?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            {selectedProvider && !isCustomEndpoint && (
              <div className="space-y-2">
                <label htmlFor="model" className="text-sm font-medium">Model</label>
                <select
                  id="model"
                  value={model}
                  onChange={(e) => { setModel(e.target.value); setTestResult(null); }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select a model…</option>
                  {selectedProvider.models.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            )}

            {isCustomEndpoint && (
              <>
                <div className="space-y-2">
                  <label htmlFor="endpointUrl" className="text-sm font-medium">Endpoint URL</label>
                  <Input
                    id="endpointUrl"
                    type="url"
                    value={endpointUrl}
                    onChange={(e) => { setEndpointUrl(e.target.value); setTestResult(null); }}
                    placeholder="https://your-resource.services.ai.azure.com/models"
                  />
                  <p className="text-xs text-muted-foreground">
                    Your Azure AI Foundry deployment endpoint URL
                  </p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="modelName" className="text-sm font-medium">Deployed Model Name</label>
                  <Input
                    id="modelName"
                    value={model}
                    onChange={(e) => { setModel(e.target.value); setTestResult(null); }}
                    placeholder="e.g. gpt-4o, Phi-4, DeepSeek-R1"
                  />
                  <p className="text-xs text-muted-foreground">
                    The name of your deployed model in Azure AI Foundry
                  </p>
                </div>
              </>
            )}

            <div className="space-y-2">
              <label htmlFor="apiKey" className="text-sm font-medium">API Key</label>
              <div className="relative">
                <Input
                  id="apiKey"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => { setApiKey(e.target.value); setTestResult(null); }}
                  placeholder="Enter your API key"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {testResult && (
              <p className={`text-sm ${testResult.success ? "text-green-500" : "text-destructive"}`} role="status">
                {testResult.message}
              </p>
            )}
          </div>
        )}
      </CardContent>

      {(editing || !hasExistingKey) && (
        <CardFooter className="gap-2">
          <Button
            variant="outline"
            onClick={handleTest}
            disabled={!provider || !model || !apiKey || (isCustomEndpoint && !endpointUrl) || testMut.isPending}
          >
            {testMut.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <FlaskConical className="mr-1 h-4 w-4" />
            )}
            Test Key
          </Button>
          <Button
            onClick={handleSave}
            disabled={!provider || !model || !apiKey || (isCustomEndpoint && !endpointUrl) || setKeyMut.isPending}
          >
            {setKeyMut.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1 h-4 w-4" />
            )}
            Save Key
          </Button>
          {hasExistingKey && (
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}

// ═══════════════════════════════════════════════════════════
//  Summarization Prompt Card
// ═══════════════════════════════════════════════════════════

function SummarizationPromptCard() {
  const { data: promptData, isLoading } = useSummarizationPrompt();
  const saveMut = useSetSummarizationPrompt();
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    if (promptData) {
      setPrompt(promptData.prompt);
    }
  }, [promptData]);

  const handleSave = () => {
    if (!prompt.trim()) return;
    saveMut.mutate(prompt);
  };

  if (isLoading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Summarization Prompt</CardTitle>
        <CardDescription>
          Customize the system prompt sent to the LLM when generating summaries.
          {promptData?.isDefault && (
            <span className="ml-1 text-xs text-muted-foreground/80">(showing default)</span>
          )}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-y"
          placeholder="Enter your summarization prompt…"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Min 10 characters, max 5000. This prompt is sent as the system instruction to the LLM.
        </p>
      </CardContent>

      <CardFooter>
        <Button onClick={handleSave} disabled={saveMut.isPending || prompt.length < 10}>
          {saveMut.isPending ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-1 h-4 w-4" />
          )}
          Save Prompt
        </Button>
        {saveMut.isSuccess && (
          <span className="ml-3 text-sm text-green-500" role="status" aria-live="polite">Saved!</span>
        )}
      </CardFooter>
    </Card>
  );
}

// ═══════════════════════════════════════════════════════════
//  Model Providers Card (admin only)
// ═══════════════════════════════════════════════════════════

interface LocalProvider {
  id: string;
  name: string;
  models: { id: string; name: string }[];
  customEndpoint?: boolean;
}

function ModelProvidersCard() {
  const { data: providers, isLoading } = useModelProviders();
  const saveMut = useSetModelProviders();

  const [localProviders, setLocalProviders] = useState<LocalProvider[]>([]);
  const [dirty, setDirty] = useState(false);

  // New provider form
  const [newProviderId, setNewProviderId] = useState("");
  const [newProviderName, setNewProviderName] = useState("");
  const [newProviderCustom, setNewProviderCustom] = useState(false);
  const [showAddProvider, setShowAddProvider] = useState(false);

  // New model form (tracks which provider is being edited)
  const [addingModelTo, setAddingModelTo] = useState<string | null>(null);
  const [newModelId, setNewModelId] = useState("");
  const [newModelName, setNewModelName] = useState("");

  useEffect(() => {
    if (providers) {
      setLocalProviders(providers.map((p) => ({ ...p, models: [...p.models] })));
      setDirty(false);
    }
  }, [providers]);

  const handleSave = () => {
    saveMut.mutate(localProviders, {
      onSuccess: () => setDirty(false),
    });
  };

  const addProvider = () => {
    const id = newProviderId.trim().toLowerCase().replace(/\s+/g, "-");
    const name = newProviderName.trim();
    if (!id || !name) return;
    if (localProviders.some((p) => p.id === id)) return;
    setLocalProviders([...localProviders, { id, name, models: [], customEndpoint: newProviderCustom || undefined }]);
    setNewProviderId("");
    setNewProviderName("");
    setNewProviderCustom(false);
    setShowAddProvider(false);
    setDirty(true);
  };

  const removeProvider = (id: string) => {
    setLocalProviders(localProviders.filter((p) => p.id !== id));
    setDirty(true);
  };

  const addModel = (providerId: string) => {
    const mid = newModelId.trim();
    const mname = newModelName.trim();
    if (!mid || !mname) return;
    setLocalProviders(localProviders.map((p) => {
      if (p.id !== providerId) return p;
      if (p.models.some((m) => m.id === mid)) return p;
      return { ...p, models: [...p.models, { id: mid, name: mname }] };
    }));
    setNewModelId("");
    setNewModelName("");
    setAddingModelTo(null);
    setDirty(true);
  };

  const removeModel = (providerId: string, modelId: string) => {
    setLocalProviders(localProviders.map((p) => {
      if (p.id !== providerId) return p;
      return { ...p, models: p.models.filter((m) => m.id !== modelId) };
    }));
    setDirty(true);
  };

  if (isLoading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings2 className="h-4 w-4" />
          Model Providers
        </CardTitle>
        <CardDescription>
          Manage LLM providers and their available models. Users will see these options when configuring summarization.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {localProviders.map((p) => (
          <div key={p.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-medium text-sm">{p.name}</span>
                <span className="ml-2 text-xs text-muted-foreground font-mono">{p.id}</span>
                {p.customEndpoint && (
                  <span className="ml-2 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 rounded px-1.5 py-0.5">
                    custom endpoint
                  </span>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={() => removeProvider(p.id)}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            {!p.customEndpoint && (
              <div className="pl-2 space-y-1">
                {p.models.length === 0 && (
                  <p className="text-xs text-muted-foreground italic">No models configured</p>
                )}
                {p.models.map((m) => (
                  <div key={m.id} className="flex items-center justify-between text-sm py-0.5">
                    <span>
                      {m.name} <span className="text-xs text-muted-foreground font-mono">({m.id})</span>
                    </span>
                    <button
                      onClick={() => removeModel(p.id, m.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {addingModelTo === p.id ? (
                  <div className="flex items-end gap-2 pt-1">
                    <div className="space-y-1 flex-1">
                      <label className="text-xs text-muted-foreground">Model ID</label>
                      <Input
                        value={newModelId}
                        onChange={(e) => setNewModelId(e.target.value)}
                        placeholder="e.g. gpt-4o"
                        className="h-7 text-xs"
                      />
                    </div>
                    <div className="space-y-1 flex-1">
                      <label className="text-xs text-muted-foreground">Display Name</label>
                      <Input
                        value={newModelName}
                        onChange={(e) => setNewModelName(e.target.value)}
                        placeholder="e.g. GPT-4o"
                        className="h-7 text-xs"
                      />
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => addModel(p.id)}>
                      Add
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAddingModelTo(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs gap-1"
                    onClick={() => { setAddingModelTo(p.id); setNewModelId(""); setNewModelName(""); }}
                  >
                    <Plus className="h-3 w-3" /> Add model
                  </Button>
                )}
              </div>
            )}

            {p.customEndpoint && (
              <p className="text-xs text-muted-foreground pl-2">
                Users provide their own endpoint URL and model name.
              </p>
            )}
          </div>
        ))}

        {showAddProvider ? (
          <div className="rounded-lg border border-dashed p-3 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-medium">Provider ID</label>
                <Input
                  value={newProviderId}
                  onChange={(e) => setNewProviderId(e.target.value)}
                  placeholder="e.g. mistral"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Display Name</label>
                <Input
                  value={newProviderName}
                  onChange={(e) => setNewProviderName(e.target.value)}
                  placeholder="e.g. Mistral AI"
                  className="h-8 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={newProviderCustom}
                onChange={(e) => setNewProviderCustom(e.target.checked)}
                className="rounded"
              />
              Custom endpoint (user provides URL + model name)
            </label>
            <div className="flex gap-2">
              <Button size="sm" onClick={addProvider}>Add Provider</Button>
              <Button size="sm" variant="ghost" onClick={() => setShowAddProvider(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setShowAddProvider(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Provider
          </Button>
        )}
      </CardContent>

      <CardFooter>
        <Button onClick={handleSave} disabled={!dirty || saveMut.isPending}>
          {saveMut.isPending ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-1 h-4 w-4" />
          )}
          Save Providers
        </Button>
        {saveMut.isSuccess && !dirty && (
          <span className="ml-3 text-sm text-green-500" role="status" aria-live="polite">Saved!</span>
        )}
      </CardFooter>
    </Card>
  );
}
