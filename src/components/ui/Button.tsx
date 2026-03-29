import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive" | "ghost-destructive";
  size?: "sm" | "md" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = "", variant = "primary", size = "md", ...props }, ref) => {
    const baseStyles = "inline-flex items-center justify-center rounded-xl font-bold uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none";
    
    const variants = {
      primary: "bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90",
      secondary: "bg-muted text-foreground hover:bg-muted/80",
      outline: "border border-border bg-background text-foreground hover:bg-muted",
      ghost: "text-muted-foreground hover:text-foreground hover:bg-muted/50",
      destructive: "bg-destructive/10 text-destructive-foreground hover:bg-destructive/90",
      "ghost-destructive": "text-destructive hover:bg-destructive/10",
    };

    const sizes = {
      sm: "h-8 px-3 text-[10px]",
      md: "h-10 px-5 text-xs",
      lg: "h-12 px-8 text-sm",
      icon: "h-9 w-9",
    };

    const combinedClassName = `${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`;

    return (
      <button
        ref={ref}
        className={combinedClassName}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
