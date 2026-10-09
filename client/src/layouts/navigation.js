import {
  BadgeCheck,
  Building2,
  FileText,
  Home,
  LayoutDashboard,
  MapPinned,
  ScrollText,
  UserCog,
  Users,
} from 'lucide-react';

/** `soon` marks modules scheduled for later phases; they render disabled. */
export const adminNav = [
  {
    label: 'Overview',
    items: [{ to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Administration',
    items: [
      { to: '/admin/barangays', label: 'Barangays', icon: Building2 },
      { to: '/admin/locations', label: 'Provinces & Cities', icon: MapPinned },
      { to: '/admin/users', label: 'Users', icon: UserCog },
      { to: '/admin/audit-trail', label: 'Audit Trail', icon: ScrollText },
    ],
  },
];

export function brgyNav(role) {
  return [
    {
      label: 'Overview',
      items: [{ to: '/brgy/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      label: 'Records',
      items: [
        { to: '/brgy/residents', label: 'Residents', icon: Users },
        { to: '/brgy/households', label: 'Households', icon: Home },
        { label: 'Eligibility', icon: BadgeCheck, soon: 'Phase 5' },
        { label: 'Reports', icon: FileText, soon: 'Phase 6' },
      ],
    },
    ...(role === 'brgy_admin'
      ? [
          {
            label: 'Barangay',
            items: [
              { to: '/brgy/users', label: 'Staff accounts', icon: UserCog },
              { to: '/brgy/activity', label: 'Activity log', icon: ScrollText },
            ],
          },
        ]
      : []),
  ];
}
