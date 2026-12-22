import React from "react";
import { FaTimes } from "react-icons/fa";



const AuthInput = (
  {
    type = "text",
    name,
    value,
    onChange,
    placeholder,
    icon: Icon,
    rightIcon,
    onRightIconClick,
    error = false,
    errorMessage,
    disabled = false,
    onClear,
    showClearButton = false,
    className = "",
    theme = "light",
    ...register
  },
  ref
) => {

  return (
    <div className={className}>
      <div className="relative">
        {/* Left Icon */}
        {Icon && (
          <Icon className="absolute left-4 top-1/2 transform -translate-y-1/2 text-base-content/50 text-sm" />
        )}

        {/* Input Field */}
        <input
          ref={ref}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          {...register}
          aria-label={placeholder}
          aria-invalid={error || undefined}
          className={`h-12 w-full rounded-xl border bg-base-200/60 ${Icon ? "pl-11" : "pl-4"} pr-12 ${
            error ? "border-error" : "border-base-300"
          } text-base-content placeholder:text-base-content/50 transition-colors focus:border-primary focus:bg-base-100 focus:outline-none ${
            disabled ? "cursor-not-allowed opacity-50" : ""
          }`}
        />

        {/* Right Icon or Clear Button */}
        <div className="absolute right-4 top-1/2 transform -translate-y-1/2 flex items-center space-x-2">
          {error && (
            <div className="w-6 h-6 bg-red-500 rounded-full flex items-center justify-center">
              <span className="text-white text-xs font-bold">!</span>
            </div>
          )}

          {showClearButton && value && !error && (
            <button
              type="button"
              onClick={onClear}
              className="text-base-content/50 hover:text-base-content transition-colors"
            >
              <FaTimes />
            </button>
          )}

          {rightIcon && !showClearButton && (
            <button
              type="button"
              onClick={onRightIconClick}
              aria-label="Show or hide password"
              className="text-base-content/50 hover:text-base-content transition-colors"
            >
              {rightIcon}
            </button>
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && errorMessage && (
        <p className="mt-2 text-sm text-red-500">{errorMessage}</p>
      )}
    </div>
  );
};

export default AuthInput;
