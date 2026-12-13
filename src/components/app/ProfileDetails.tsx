import { AtSign, CalendarDays, Clock3, Fingerprint, Info, Phone, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import type { TelegramProfile } from "@/lib/telegram/dialogs";

type ProfileDetailsData = Omit<Partial<TelegramProfile>, "id"> & { id?: string | number };

function formatBirthday(birthday: NonNullable<TelegramProfile["birthday"]>) {
  const date = new Date(Date.UTC(birthday.year || 2000, birthday.month - 1, birthday.day));
  return new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", ...(birthday.year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(date);
}

function formatStatus(status: TelegramProfile["status"]) {
  if (!status) return "Not available";
  switch (status.kind) {
    case "online": return "Online";
    case "offline": return status.wasOnline ? `Last seen ${new Date(status.wasOnline * 1000).toLocaleString()}` : "Offline";
    case "recently": return "Last seen recently";
    case "lastWeek": return "Last seen within a week";
    case "lastMonth": return "Last seen within a month";
  }
}

function Detail({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return <div className="flex items-start gap-4 border-t border-border py-4"><Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0 flex-1"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words whitespace-pre-wrap text-sm font-medium leading-relaxed">{value}</dd></div></div>;
}

export function ProfileDetails({ profile, preview = false, self = false }: { profile: ProfileDetailsData; preview?: boolean; self?: boolean }) {
  const isUser = !profile.kind || profile.kind === "user";
  const username = preview ? undefined : profile.username?.replace(/^@/, "");
  const otherUsernames = preview ? [] : (profile.usernames || []).filter((item) => item.toLowerCase() !== username?.toLowerCase());
  const unavailable = preview ? "Available after sign-in" : "Not available";
  const phone = profile.phone ? `+${profile.phone.replace(/^\+/, "")}` : unavailable;

  return (
    <dl>
      {isUser && <><Detail icon={UserRound} label="First name" value={profile.firstName || unavailable} /><Detail icon={UserRound} label="Last name" value={profile.lastName || unavailable} /></>}
      <Detail icon={AtSign} label="Username" value={username ? `@${username}` : preview ? unavailable : "Not set or not available"} />
      {otherUsernames.length > 0 && <Detail icon={AtSign} label="Other active usernames" value={otherUsernames.map((item) => `@${item.replace(/^@/, "")}`).join("\n")} />}
      <Detail icon={Fingerprint} label="Telegram ID" value={preview ? unavailable : String(profile.id || unavailable)} />
      {isUser && <><Detail icon={Phone} label="Phone number" value={preview ? unavailable : phone} /><Detail icon={CalendarDays} label="Birthday" value={!preview && profile.birthday ? formatBirthday(profile.birthday) : unavailable} /><Detail icon={Clock3} label="Status" value={preview ? unavailable : formatStatus(profile.status)} />{!self && profile.commonChatsCount !== undefined && <Detail icon={UsersRound} label="Groups in common" value={profile.commonChatsCount.toLocaleString()} />}</>}
      {!isUser && profile.membersCount !== undefined && <Detail icon={UsersRound} label={profile.kind === "channel" ? "Subscribers" : "Members"} value={profile.membersCount.toLocaleString()} />}
      <Detail icon={Info} label="Bio" value={!preview && profile.about ? profile.about : unavailable} />
    </dl>
  );
}
