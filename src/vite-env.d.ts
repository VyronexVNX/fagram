/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_INFURA_BSC_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
