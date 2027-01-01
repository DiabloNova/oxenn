"use client";

import React from "react";
import { Breadcrumb } from "@/components/Breadcrumb";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/Card";
import { useTheme } from "@/components/ThemeProvider";

/**
 * Renders the localized Entity Explorer page with knowledge graph information and a visualizer placeholder.
 */
export default function EntitiesPage() {
  const { language } = useTheme();

  const breadcrumbItems = [
    { label: language === "fa" ? "داشبورد" : "Dashboard", href: "/dashboard" },
    { label: language === "fa" ? "کاوشگر مفاهیم و موجودیت‌ها" : "Entity Explorer" },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumb items={breadcrumbItems} />
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {language === "fa" ? "کاوشگر مفاهیم و موجودیت‌ها" : "Entity Explorer"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {language === "fa"
              ? "مدیریت ارتباط‌های موجود در گراف دانش و بررسی پیوند برند شما با مفاهیم کلیدی در سامانه‌های هوش مصنوعی."
              : "Manage knowledge graph associations and how your brand links with key AI concept schemas."}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{language === "fa" ? "نمایش ارتباط‌های گراف دانش" : "Knowledge Graph Connection Map"}</CardTitle>
            <CardDescription>
              {language === "fa"
                ? "بررسی حضور و هویت دیجیتال برند در ویکی‌داده (Wikidata) و پایگاه‌های داده گراف معنایی."
                : "Evaluation of your digital identity footprint on Wikidata and semantic vector graph databases."}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 flex items-center justify-center border border-dashed border-[var(--border)] rounded-[var(--radius-md)] bg-[var(--background)]">
            <span className="text-sm text-[var(--text-muted)]">
              {language === "fa" ? "بخش پایگاه دانش و گراف مفاهیم مرتبط (به زودی در فازهای بعدی)" : "Knowledge Graph Visualizer (Coming in future phases)"}
            </span>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
