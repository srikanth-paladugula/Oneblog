import { useState } from "react";
import { Calendar, Mail, Shield, BookOpen, FileText, Bookmark } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";

interface UserProfileProps {
  showName?: boolean;
  children?: React.ReactNode;
}

export function UserProfile({ showName, children }: UserProfileProps) {
  const { user, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);

  if (!user) return null;

  const handleOpen = (isOpen: boolean) => {
    if (isOpen) refreshUser();
    setOpen(isOpen);
  };

  const initials =
    user.firstName.charAt(0).toUpperCase() +
    (user.lastName ? user.lastName.charAt(0).toUpperCase() : "");

  const memberSince = new Date(user.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <Popover open={open} onOpenChange={handleOpen}>
      <PopoverTrigger asChild>
        <button
          className="flex w-full items-center gap-2 rounded-xl transition-all cursor-pointer"
          aria-label="View profile"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initials}
          </span>
          {showName && (
            <span className="truncate text-sm">{user.firstName}</span>
          )}
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-64 border bg-white/70 dark:bg-slate-900/80 backdrop-blur-2xl shadow-xl ring-1 ring-border/50">
        {/* Name and email */}
        <div className="flex items-center gap-3 mb-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground ring-2 ring-primary/30">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate">
              {user.firstName} {user.lastName}
            </p>
            <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
              <Mail className="h-3 w-3 shrink-0" />
              {user.email}
            </p>
          </div>
        </div>

        <Separator className="mb-3" />

        {/* Badges */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge variant="secondary" className="text-[10px]">
            {user.provider}
          </Badge>
          <Badge
            variant={user.emailVerified ? "default" : "destructive"}
            className="text-[10px]"
          >
            <Shield className="h-2.5 w-2.5 mr-0.5" />
            {user.emailVerified ? "Verified" : "Unverified"}
          </Badge>
        </div>

        {/* Member since */}
        <p className="text-xs text-muted-foreground flex items-center gap-1 mb-3">
          <Calendar className="h-3 w-3 shrink-0" />
          Member since {memberSince}
        </p>

        <Separator className="mb-3" />

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <BookOpen className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
            <p className="text-sm font-semibold">{user.blogCount ?? 0}</p>
            <p className="text-[10px] text-muted-foreground">Blogs</p>
          </div>
          <div>
            <FileText className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
            <p className="text-sm font-semibold">{user.postCount ?? 0}</p>
            <p className="text-[10px] text-muted-foreground">Posts</p>
          </div>
          <div>
            <Bookmark className="h-3.5 w-3.5 mx-auto mb-0.5 text-muted-foreground" />
            <p className="text-sm font-semibold">{user.bookmarkCount ?? 0}</p>
            <p className="text-[10px] text-muted-foreground">Bookmarks</p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
