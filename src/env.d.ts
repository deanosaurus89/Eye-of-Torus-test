/** Injected by Vite. False in the regular web build; true only in the offline file build. */
declare const __OFFLINE__: boolean;
/** Doc images inlined by the offline HTML. Absent in the regular web build. */
interface Window {
  __MW_DOCS?: Record<string, string>;
}
