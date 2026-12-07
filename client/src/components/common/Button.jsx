function Button({
  as: Component = "button",
  variant = "secondary",
  className = "",
  type = "button",
  children,
  ...props
}) {
  const classes = ["nt-button", `nt-button--${variant}`, className].filter(Boolean).join(" ");

  return (
    <Component
      className={classes}
      {...(Component === "button" ? { type } : {})}
      {...props}
    >
      {children}
    </Component>
  );
}

export default Button;
