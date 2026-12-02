import {
  Archive, BadgeCheck, Bell, Book, Briefcase, Calendar, CircleHelp, ClipboardCheck, Clock, Ellipsis, File, FileCheck, FileText, Folder, FolderOpen, Globe,
  Heart, House, IdCard, Image, Key, Mail, MapPin, Package, PawPrint, Pill, Receipt, ScanLine, Shield, Stamp,
  Star, Syringe, Tag, TestTube, User, Users, Wrench,
  type LucideIcon,
} from 'lucide-react';

/** Req 24.7: one closed registry from `AppConfig` icon names to bundled icon components. */
export type IconComponent = LucideIcon;

const REGISTRY: Readonly<Record<string, IconComponent>> = Object.freeze({
  archive: Archive,
  'badge-check': BadgeCheck,
  bell: Bell,
  book: Book,
  briefcase: Briefcase,
  calendar: Calendar,
  'clipboard-check': ClipboardCheck,
  clock: Clock,
  'file-check': FileCheck,
  file: File,
  'file-text': FileText,
  folder: Folder,
  'folder-open': FolderOpen,
  globe: Globe,
  heart: Heart,
  home: House,
  'id-card': IdCard,
  image: Image,
  key: Key,
  mail: Mail,
  'map-pin': MapPin,
  'more-horizontal': Ellipsis,
  package: Package,
  'paw-print': PawPrint,
  pill: Pill,
  receipt: Receipt,
  'scan-line': ScanLine,
  shield: Shield,
  stamp: Stamp,
  star: Star,
  syringe: Syringe,
  tag: Tag,
  'test-tube': TestTube,
  user: User,
  users: Users,
  wrench: Wrench,
});

export const GENERIC_ICON: IconComponent = CircleHelp;

/** Known icon names, for tests and docs. */
export const ICON_NAMES: readonly string[] = Object.freeze(Object.keys(REGISTRY));

/** Returns the component for `name`, or the generic icon when the name is missing or unknown. */
export function resolveIcon(name: string | undefined): IconComponent {
  if (name === undefined || !Object.prototype.hasOwnProperty.call(REGISTRY, name)) return GENERIC_ICON;
  return REGISTRY[name] ?? GENERIC_ICON;
}
