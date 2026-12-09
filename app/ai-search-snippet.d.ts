import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type { ChatBubbleSnippet, Theme } from '@cloudflare/ai-search-snippet';
import type { SearchModalSnippet } from '@cloudflare/ai-search-snippet/search';

type ChatBubbleSnippetAttributes = DetailedHTMLProps<
  HTMLAttributes<ChatBubbleSnippet>,
  ChatBubbleSnippet
> & {
  'api-url': string;
  placeholder?: string;
  theme?: Theme;
  'hide-branding'?: boolean | string;
  translations?: string;
  'chat-query-rewrite'?: string;
};

type SearchModalSnippetAttributes = DetailedHTMLProps<
  HTMLAttributes<SearchModalSnippet>,
  SearchModalSnippet
> & {
  'api-url'?: string;
  placeholder?: string;
  theme?: 'light' | 'dark' | 'auto';
  shortcut?: string;
  'use-meta-key'?: string;
  'max-results'?: number;
  'hide-branding'?: boolean | string;
  'show-url'?: boolean | string;
  'hide-thumbnails'?: boolean | string;
  'disable-analytics'?: boolean | string;
  'request-options'?: string;
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'chat-bubble-snippet': ChatBubbleSnippetAttributes;
      'search-modal-snippet': SearchModalSnippetAttributes;
    }
  }
}

declare module 'react/jsx-runtime' {
  namespace JSX {
    interface IntrinsicElements {
      'chat-bubble-snippet': ChatBubbleSnippetAttributes;
      'search-modal-snippet': SearchModalSnippetAttributes;
    }
  }
}

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'chat-bubble-snippet': ChatBubbleSnippetAttributes;
      'search-modal-snippet': SearchModalSnippetAttributes;
    }
  }
}
