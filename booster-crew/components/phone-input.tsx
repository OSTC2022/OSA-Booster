"use client";

import type { InputHTMLAttributes } from "react";

import { formatPhoneInput } from "@/lib/format";

type PhoneInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/**
 * 연락처 입력창 — 숫자만 입력해도 010-5682-6161 처럼 자동으로 하이픈이 들어간다.
 * (모든 연락처 입력창에서 이 컴포넌트를 쓴다)
 */
export function PhoneInput({ value, onValueChange, ...rest }: PhoneInputProps) {
  return (
    <input
      {...rest}
      type="tel"
      inputMode="tel"
      autoComplete={rest.autoComplete ?? "tel"}
      value={formatPhoneInput(value)}
      onChange={(e) => onValueChange(formatPhoneInput(e.target.value))}
    />
  );
}
