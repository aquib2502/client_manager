"use client";

/**
 * The app's icon set: Phosphor, duotone by default (a solid tint under a crisp outline),
 * which reads as one consistent, premium family. Each icon is imported from its own file so
 * only the icons used here end up in the bundle.
 *
 * Names match what the components already use, so swapping a glyph happens only here.
 */
import type { ComponentType } from "react";
import type { IconProps, IconWeight } from "@phosphor-icons/react";
import { Alarm } from "@phosphor-icons/react/dist/csr/Alarm";
import { ArrowLeft as PArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { ArrowRight as PArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { ArrowsClockwise } from "@phosphor-icons/react/dist/csr/ArrowsClockwise";
import { BellRinging } from "@phosphor-icons/react/dist/csr/BellRinging";
import { CalendarCheck as PCalendarCheck } from "@phosphor-icons/react/dist/csr/CalendarCheck";
import { CalendarDots } from "@phosphor-icons/react/dist/csr/CalendarDots";
import { Car as PCar } from "@phosphor-icons/react/dist/csr/Car";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Check as PCheck } from "@phosphor-icons/react/dist/csr/Check";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { ClockCountdown } from "@phosphor-icons/react/dist/csr/ClockCountdown";
import { CurrencyInr } from "@phosphor-icons/react/dist/csr/CurrencyInr";
import { DeviceMobile } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { DotsThreeOutline } from "@phosphor-icons/react/dist/csr/DotsThreeOutline";
import { DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { Eye as PEye } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeSlash } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { FileArrowDown } from "@phosphor-icons/react/dist/csr/FileArrowDown";
import { Files } from "@phosphor-icons/react/dist/csr/Files";
import { FileXls } from "@phosphor-icons/react/dist/csr/FileXls";
import { FunnelSimple } from "@phosphor-icons/react/dist/csr/FunnelSimple";
import { LockKey } from "@phosphor-icons/react/dist/csr/LockKey";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { MapPin as PMapPin } from "@phosphor-icons/react/dist/csr/MapPin";
import { Notebook } from "@phosphor-icons/react/dist/csr/Notebook";
import { NotePencil } from "@phosphor-icons/react/dist/csr/NotePencil";
import { PencilSimple } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { Phone as PPhone } from "@phosphor-icons/react/dist/csr/Phone";
import { Plus as PPlus } from "@phosphor-icons/react/dist/csr/Plus";
import { SidebarSimple } from "@phosphor-icons/react/dist/csr/SidebarSimple";
import { SignOut } from "@phosphor-icons/react/dist/csr/SignOut";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { UsersThree } from "@phosphor-icons/react/dist/csr/UsersThree";
import { WhatsappLogo } from "@phosphor-icons/react/dist/csr/WhatsappLogo";
import { X as PX } from "@phosphor-icons/react/dist/csr/X";

export type AppIconProps = Omit<IconProps, "ref"> & { strokeWidth?: number };
export type AppIcon = ComponentType<AppIconProps>;

function make(Base: ComponentType<IconProps>, weight: IconWeight = "duotone"): AppIcon {
  function Icon(props: AppIconProps) {
    const rest = { ...props };
    delete rest.strokeWidth; // Lucide-era prop; Phosphor uses weights instead
    return <Base weight={weight} {...rest} />;
  }
  Icon.displayName = Base.displayName;
  return Icon;
}

// Navigation and section icons
export const CalendarCheck = make(PCalendarCheck);
export const Users = make(UsersThree);
export const FileText = make(Files);
export const Car = make(PCar);
export const MoreHorizontal = make(SquaresFour);
export const PanelToggle = make(SidebarSimple);
export const LogOut = make(SignOut);

// Contact
export const Phone = make(PPhone, "fill");
export const MessageCircle = make(WhatsappLogo, "fill");
export const Smartphone = make(DeviceMobile);
export const Mail = make(EnvelopeSimple);
export const MapPin = make(PMapPin);
export const NotebookText = make(Notebook);

// Money
export const Rupee = make(CurrencyInr, "bold");
export const Renewals = make(ArrowsClockwise);

// Status and time
export const CalendarClock = make(CalendarDots);
export const AlarmClock = make(Alarm);
export const BellRing = make(BellRinging);
export const CheckCircle2 = make(CheckCircle);
export const CalendarRange = make(ClockCountdown);

// Actions
export const Plus = make(PPlus, "bold");
export const Check = make(PCheck, "bold");
export const Pencil = make(PencilSimple);
export const Trash2 = make(Trash);
export const RefreshCw = make(ArrowsClockwise, "bold");
export const NotebookPen = make(NotePencil);
export const Download = make(DownloadSimple, "bold");
export const Upload = make(UploadSimple);
export const FileDown = make(FileArrowDown);
export const FileSpreadsheet = make(FileXls);
export const Search = make(MagnifyingGlass, "bold");
export const Filter = make(FunnelSimple);
export const X = make(PX, "bold");
export const Lock = make(LockKey);
export const Eye = make(PEye);
export const EyeOff = make(EyeSlash);

// Direction
export const ArrowLeft = make(PArrowLeft, "bold");
export const ArrowRight = make(PArrowRight, "bold");
export const ChevronRight = make(CaretRight, "bold");
export const ChevronDown = make(CaretDown, "bold");
export const Dots = make(DotsThreeOutline, "fill");
