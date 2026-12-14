// components/admin/menu-config.tsx
//
// The navigation TREE is generated from the single source of truth at
// `shared/admin-navigation.json` (see `scripts/generate-admin-nav.mjs`).
// This file only maps the generated data to React icons, applies the
// MenuLink/MenuSection shapes used by the sidebar, and exposes the
// lookup helpers (search index, active link, nav context).
//
// Do NOT add links here â€” edit shared/admin-navigation.json and run:
//   node scripts/generate-admin-nav.mjs
//
// Drill-down convention: links may nest arbitrarily deep via `children`.
// The sidebar row for a parent opens its sub-tree (it does not navigate),
// so any parent whose own landing page must remain reachable repeats
// itself as the FIRST entry of its own `children`.

import React from "react";
import {
  AccountBalance,
  Analytics as AnalyticsIcon,
  Assessment,
  Assignment,
  Campaign,
  Category,
  Chat,
  Code,
  CreditCard,
  Dashboard as DashboardIcon,
  Description,
  Discount,
  Email,
  FactCheck,
  GroupWork,
  Image as ImageIcon,
  Inventory,
  Inventory2,
  LocalShipping,
  Menu as MenuIcon,
  MenuOpen,
  Notifications,
  Payment,
  People,
  Person2,
  PointOfSale,
  Replay,
  Search,
  Segment,
  Settings as SettingsIcon,
  Shield,
  ShoppingBag,
  Storefront,
  Straighten,
  Tag,
  VpnKey,
  Widgets,
} from "@mui/icons-material";
import {
  generatedNavSections,
  type GeneratedNavLink,
  type GeneratedNavSection,
} from "./menu-config.generated";

export interface MenuLink {
  name: string;
  href: string;
  icon?: React.ReactNode;
  /** Roles allowed to see this link in the portal navigation. */
  roles?: Array<"admin" | "seller" | "customer" | "support">;
  showUnreadCount?: boolean;
  showContactCount?: boolean;
  showOrderCount?: boolean;
  absolute?: boolean;
  /** Optional sub-tree â€” links may nest arbitrarily deep. */
  children?: MenuLink[];
}

export interface MenuSection {
  title: string;
  slug: string;
  links: MenuLink[];
  /** Sections without an explicit role list are admin-only. */
  roles?: Array<"admin" | "seller" | "customer" | "support">;
}

const iconMap: Record<string, React.ReactNode> = {
  storefront: <Storefront />,
  shipping: <LocalShipping />,
  placements: <MenuOpen />,
  payouts: <AccountBalance />,
  dashboard: <DashboardIcon />,
  live: <AnalyticsIcon />,
  sales: <AnalyticsIcon />,
  customers: <Person2 />,
  inventory: <Inventory />,
  users: <People />,
  shield: <Shield />,
  sellers: <ShoppingBag />,
  requests: <ShoppingBag />,
  segments: <Segment />,
  messages: <Email />,
  chat: <Chat />,
  review: <Assignment />,
  box: <Inventory2 />,
  products: <Inventory2 />,
  categories: <Category />,
  property: <Widgets />,
  brands: <Tag />,
  attributes: <Assignment />,
  sets: <Widgets />,
  groups: <GroupWork />,
  units: <Straighten />,
  collections: <ImageIcon />,
  stock: <Inventory />,
  orders: <ShoppingBag />,
  refunds: <Replay />,
  invoices: <Description />,
  payments: <Payment />,
  finances: <AccountBalance />,
  gateways: <CreditCard />,
  carriers: <LocalShipping />,
  shipments: <LocalShipping />,
  campaigns: <Campaign />,
  ads: <Discount />,
  promotions: <Discount />,
  email: <Email />,
  content: <Code />,
  menu: <MenuIcon />,
  hero: <ImageIcon />,
  tiles: <MenuIcon />,
  badges: <ImageIcon />,
  seo: <Search />,
  pages: <Description />,
  pos: <PointOfSale />,
  settings: <SettingsIcon />,
  reports: <Assessment />,
  audit: <FactCheck />,
  secrets: <VpnKey />,
  notifications: <Notifications />,
};

type Role = NonNullable<MenuLink["roles"]>[number];

function mapRoles(roles?: string[]): MenuLink["roles"] {
  if (!roles?.length) return undefined;
  return roles as Role[];
}

function toMenuLink(link: GeneratedNavLink): MenuLink {
  return {
    name: link.label,
    href: link.web ?? `#${link.id}`,
    icon: iconMap[link.icon],
    roles: mapRoles(link.roles),
    showUnreadCount: link.badge === "unread" || undefined,
    showContactCount: link.badge === "contact" || undefined,
    showOrderCount: link.badge === "orders" || undefined,
    children: link.children?.length ? link.children.map(toMenuLink) : undefined,
  };
}

function toMenuSection(section: GeneratedNavSection): Omit<MenuSection, "slug"> {
  return {
    title: section.title,
    roles: mapRoles(section.roles),
    links: section.links.map(toMenuLink),
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Full menu â€” one section per module (generated from the shared manifest).
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const rawMenuConfig: Array<Omit<MenuSection, "slug">> =
  generatedNavSections.map(toMenuSection);

const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const menuConfig: MenuSection[] = rawMenuConfig.map((section) => ({
  ...section,
  slug: slugify(section.title),
}));

export const SETTINGS_SLUG = "settings";
export const settingsSection =
  menuConfig.find((s) => s.slug === SETTINGS_SLUG) ?? null;
export const mainSections = menuConfig.filter((s) => s.slug !== SETTINGS_SLUG);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Recursive walker â€” flattens any tree depth into a list of entries,
// each carrying its ancestor chain (root â†’ immediate parent).
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export interface LinkRef {
  name: string;
  href: string;
}

export interface ActiveLinkInfo {
  /** The link's own display name. */
  name: string;
  /** The section it belongs to (e.g. "Channels"). */
  sectionTitle: string;
  /** The matched href. */
  href: string;
  /** The link's icon, when present. */
  icon?: React.ReactNode;
  /** Immediate parent name, when nested. */
  parentName?: string;
  /** Immediate parent href â€” used to locate the sibling set. */
  parentHref?: string;
  /** Full ancestor chain (root â†’ immediate parent). Empty for top-level links. */
  ancestors: LinkRef[];
}

function walkLinks(
  links: MenuLink[],
  sectionTitle: string,
  ancestors: LinkRef[],
): ActiveLinkInfo[] {
  const out: ActiveLinkInfo[] = [];
  for (const link of links) {
    const parent = ancestors[ancestors.length - 1];
    out.push({
      name: link.name,
      href: link.href,
      icon: link.icon,
      sectionTitle,
      parentName: parent?.name,
      parentHref: parent?.href,
      ancestors,
    });
    if (link.children?.length) {
      out.push(
        ...walkLinks(link.children, sectionTitle, [
          ...ancestors,
          { name: link.name, href: link.href },
        ]),
      );
    }
  }
  return out;
}

// Breadcrumb label used by search results, e.g.
// "Channels â€º Store â€º Content â€º Navigation".
const breadcrumb = (sectionTitle: string, ancestors: LinkRef[]) =>
  [sectionTitle, ...ancestors.map((a) => a.name)].join(" â€º ");

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Flat search index â€” every navigable link at any depth.
// Deduped by href, so a parent that repeats itself as the first child
// of its own sub-tree only appears once (the shallower entry wins).
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const allLinks = (() => {
  const seen = new Set<string>();
  return menuConfig.flatMap((section) =>
    walkLinks(section.links, section.title, [])
      .filter((entry) => {
        if (seen.has(entry.href)) return false;
        seen.add(entry.href);
        return true;
      })
      .map((entry) => ({
        name: entry.name,
        href: entry.href,
        icon: entry.icon,
        sectionTitle: breadcrumb(entry.sectionTitle, entry.ancestors),
      })),
  );
})();

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Active-link lookup.
// Deepest-href-first index, so the most specific page wins over a
// shorter prefix. Same-length ties break in insertion order, which is
// parent-before-mirror â€” so a shallow parent beats its own mirror entry
// when both share an href (matches the previous single-level behaviour).
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const matches = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/");

const flatIndex: ActiveLinkInfo[] = menuConfig
  .flatMap((section) => walkLinks(section.links, section.title, []))
  .sort((a, b) => b.href.length - a.href.length);

function matchLink(pathname: string): ActiveLinkInfo | null {
  const exact = flatIndex.find((l) => l.href === pathname);
  if (exact) return exact;
  return flatIndex.find((l) => matches(pathname, l.href)) ?? null;
}

export function findActiveLink(pathname: string | null): ActiveLinkInfo | null {
  if (!pathname) return null;
  return matchLink(pathname);
}

// BFS lookup of a link object by href â€” returns the shallowest match,
// which is what we want when a mirror entry shares its parent's href.
function findLinkByHref(href: string): MenuLink | null {
  const queue: MenuLink[] = menuConfig.flatMap((s) => s.links);
  while (queue.length) {
    const link = queue.shift()!;
    if (link.href === href) return link;
    if (link.children?.length) queue.push(...link.children);
  }
  return null;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Active navigation context.
// Returns the current link + its siblings at the same level (any depth)
// so the top bar can render a "switch page" dropdown.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export interface NavContext {
  /** The currently active link. */
  current: ActiveLinkInfo;
  /** The active link's siblings â€” same level, same parent. */
  siblings: ActiveLinkInfo[];
}

export function findNavContext(pathname: string | null): NavContext | null {
  if (!pathname) return null;
  const current = matchLink(pathname);
  if (!current) return null;

  // Nested link â†’ siblings are the other children of the immediate parent.
  // The current entry is excluded so the dropdown doesn't offer the page
  // you're already on; any parent mirror entry with a different href stays.
  if (current.parentHref) {
    const parent = findLinkByHref(current.parentHref);
    const siblings: ActiveLinkInfo[] = (parent?.children ?? [])
      .filter((c) => c.href !== current.href)
      .map((c) => ({
        name: c.name,
        href: c.href,
        icon: c.icon,
        sectionTitle: current.sectionTitle,
        parentName: parent?.name,
        parentHref: parent?.href,
        ancestors: current.ancestors,
      }));
    return { current, siblings };
  }

  // Top-level link â†’ siblings are the other top-level links in the section.
  const section = menuConfig.find((s) => s.title === current.sectionTitle);
  const siblings: ActiveLinkInfo[] = (section?.links ?? []).map((l) => ({
    name: l.name,
    href: l.href,
    icon: l.icon,
    sectionTitle: current.sectionTitle,
    ancestors: [],
  }));
  return { current, siblings };
}

// Keep the React import from being tree-shaken in a surprising way when the
// icon map is the only consumer (some Next builds warn otherwise).
export const _React = React;

