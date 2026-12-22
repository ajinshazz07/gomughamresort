/**
 * The one icon set for the whole app: Phosphor, server-component safe (the `ssr` entry has no context or hooks).
 *
 * Weights, by role:
 *  - regular  interface icons (default)
 *  - duotone  amenities and highlighted features
 *  - fill     active navigation and selected states
 *  - light    quiet decorative marks
 * Sizes: 16, 20, 24 and 32px (`size-4`, `size-5`, `size-6`, `size-8`). Colour comes from `currentColor`.
 */
export type { Icon, IconWeight } from "@phosphor-icons/react";
export {
  // Actions and navigation
  XIcon, ListIcon, PlusIcon, MinusIcon, CheckIcon, PlayIcon, PauseIcon, ImagesIcon,
  CaretLeftIcon, CaretRightIcon, CaretUpIcon, CaretDownIcon,
  ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, ArrowDownRightIcon, ArrowSquareOutIcon,
  CircleIcon, CircleNotchIcon, WarningCircleIcon, MagnifyingGlassIcon,
  // Booking
  CalendarBlankIcon, CalendarCheckIcon, MoonIcon, UsersIcon, UserIcon, BedIcon, CurrencyInrIcon, CreditCardIcon, ReceiptIcon,
  // Rooms and amenities
  WavesIcon, SwimmingPoolIcon, ForkKnifeIcon, WifiHighIcon, SnowflakeIcon, CarIcon, FlowerLotusIcon, TreeIcon, ArmchairIcon,
  DoorOpenIcon, BarbellIcon, SunIcon, CoffeeIcon, BabyIcon, DogIcon, SparkleIcon, ShieldCheckIcon, BroomIcon, BellSimpleIcon,
  // Contact
  MapPinIcon, PhoneIcon, EnvelopeSimpleIcon, WhatsappLogoIcon,
  // Site menu and footer
  HouseLineIcon, InfoIcon, CompassIcon, ListChecksIcon, AddressBookIcon, SignInIcon, SignOutIcon, LockKeyIcon, ClockIcon, InstagramLogoIcon, FacebookLogoIcon,
  // Admin
  SquaresFourIcon, FileTextIcon, ImageIcon, TagIcon, WarehouseIcon, ChatCircleIcon, GlobeIcon, ChartBarIcon, GearIcon,
} from "@phosphor-icons/react/dist/ssr";
