import {
  BriefcaseBusiness,
  ChartNoAxesColumn,
  ClipboardCheck,
  CreditCard,
  FileStack,
  FileText,
  LayoutDashboard,
  Mail,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";

export type NavigationLink = {
  href: string;
  label: string;
  icon: LucideIcon;
};

type FeatureNavigation = {
  publicHref: string;
  workspaceHref: string;
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  group: "primary" | "tools";
};

const featureNavigation: FeatureNavigation[] = [
  {
    publicHref: "/job-tracker",
    workspaceHref: "/tracker",
    label: "Job tracker",
    title: "Job Tracker",
    description: "Track every application and status in one place",
    icon: BriefcaseBusiness,
    group: "primary",
  },
  {
    publicHref: "/resume-tailor",
    workspaceHref: "/resume-tailor",
    label: "Resume tailor",
    title: "Resume Tailor",
    description: "Tailor your resume for any job posting",
    icon: FileText,
    group: "tools",
  },
  {
    publicHref: "/ats-resume-checker",
    workspaceHref: "/ats-resume-checker",
    label: "ATS checker",
    title: "ATS Resume Checker",
    description: "Check your resume against ATS requirements",
    icon: ScanSearch,
    group: "tools",
  },
  {
    publicHref: "/cover-letter-generator",
    workspaceHref: "/cover-letter-generator",
    label: "Cover letter",
    title: "Cover Letter Generator",
    description: "Create a personalized cover letter",
    icon: Mail,
    group: "tools",
  },
  {
    publicHref: "/resume-bullet-improver",
    workspaceHref: "/resume-bullet-improver",
    label: "Bullet improver",
    title: "Resume Bullet Improver",
    description: "Rewrite your experience bullets",
    icon: ClipboardCheck,
    group: "tools",
  },
  {
    publicHref: "/resume-summary-generator",
    workspaceHref: "/resume-summary-generator",
    label: "Summary writer",
    title: "Resume Summary Generator",
    description: "Create a professional resume summary",
    icon: FileText,
    group: "tools",
  },
];

export const workspacePrimaryLinks: NavigationLink[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/resume-studio", label: "Resume Studio", icon: FileStack },
  { href: "/billing", label: "Credits & Billing", icon: CreditCard },
  ...featureNavigation
    .filter(({ group }) => group === "primary")
    .map(({ workspaceHref: href, label, icon }) => ({ href, label, icon })),
];

export const workspaceToolLinks: NavigationLink[] = featureNavigation
  .filter(({ group }) => group === "tools")
  .map(({ workspaceHref: href, label, icon }) => ({ href, label, icon }));

export const publicToolLinks = featureNavigation.map(
  ({ publicHref: href, title, description }) => ({
    href,
    title,
    description,
  }),
);

export const mobileToolLinks = featureNavigation
  .filter(({ group }) => group === "tools")
  .map(({ publicHref: href, title }) => ({ href, title }));

export const analyticsNavigationLink: NavigationLink = {
  href: "/analytics",
  label: "Analytics",
  icon: ChartNoAxesColumn,
};

type WorkspaceBreadcrumb = {
  label: string;
  href?: string;
};

export function getWorkspaceBreadcrumbs(
  pathname: string,
): WorkspaceBreadcrumb[] {
  if (pathname === "/dashboard") {
    return [{ label: "Dashboard" }];
  }

  if (/^\/resume\/[^/]+$/.test(pathname)) {
    return [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Resume details" },
    ];
  }

  const currentPage = [
    ...workspacePrimaryLinks,
    ...workspaceToolLinks,
    analyticsNavigationLink,
  ].find(({ href }) => href === pathname);

  return [
    { label: "Dashboard", href: "/dashboard" },
    { label: currentPage?.label ?? "Workspace" },
  ];
}
