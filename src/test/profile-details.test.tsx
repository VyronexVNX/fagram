import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileDetails } from "@/components/app/ProfileDetails";

describe("Profile details", () => {
  it("displays details Telegram provides", () => {
    render(<ProfileDetails profile={{ id: "123", kind: "user", firstName: "Alex", lastName: "Lee", username: "alex", usernames: ["alex", "alex2"], phone: "123456", birthday: { day: 5, month: 4 }, status: { kind: "recently" }, commonChatsCount: 3, about: "Hello" }} />);
    for (const value of ["Alex", "Lee", "@alex", "@alex2", "123", "+123456", "April 5", "Last seen recently", "3", "Hello"]) expect(screen.getByText(value)).toBeInTheDocument();
  });

  it("does not expose missing or preview-only private fields", () => {
    render(<ProfileDetails preview profile={{ id: "123", username: "alex", phone: "123456", about: "Private bio" }} />);
    expect(screen.queryByText("@alex")).not.toBeInTheDocument();
    expect(screen.queryByText("+123456")).not.toBeInTheDocument();
    expect(screen.queryByText("Private bio")).not.toBeInTheDocument();
    expect(screen.getAllByText("Available after sign-in").length).toBeGreaterThan(0);
  });
});
