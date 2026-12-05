import { Check } from "lucide-react";

const labels = ["利用者区分", "予約種別", "日時・人数", "お客様情報", "受付完了"];
export function BookingSteps({ currentStep }: { currentStep: number }) {
  return <div className="border-b border-border bg-background/40 px-4 py-3 sm:px-5 sm:py-4">
    <p aria-hidden="true" className="mb-3 text-sm font-semibold sm:hidden">{currentStep} / {labels.length}<span className="ml-3">{labels[currentStep - 1]}</span></p>
    <ol aria-label="予約申請の手順" className="grid min-w-0 grid-cols-5 items-start gap-2">{labels.map((label, index) => <li key={label} aria-current={currentStep === index + 1 ? "step" : undefined} className="min-w-0 text-center">
      <span aria-hidden="true" className={"block h-1 rounded-full sm:hidden " + (currentStep >= index + 1 ? "bg-primary" : "bg-muted")} />
      <span className={"hidden size-7 items-center justify-center rounded-full text-xs font-semibold sm:inline-flex " + (currentStep >= index + 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{currentStep > index + 1 ? <><Check aria-hidden="true" className="size-4"/><span className="sr-only">{index + 1} 完了</span></> : index + 1}</span>
      <span className={"sr-only sm:not-sr-only sm:mt-2 sm:block sm:break-words sm:text-xs sm:leading-5 " + (currentStep === index + 1 ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</span>
    </li>)}</ol>
  </div>;
}
