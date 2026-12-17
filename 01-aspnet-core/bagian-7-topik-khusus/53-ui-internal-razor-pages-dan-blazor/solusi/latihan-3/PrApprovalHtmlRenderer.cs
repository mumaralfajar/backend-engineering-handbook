using System;
using System.Net;

static string RenderRow(string id, string title) =>
    $"<li>{WebUtility.HtmlEncode(id)}: {WebUtility.HtmlEncode(title)}</li>";

var html = RenderRow("PR-1", "<script>alert(1)</script>");
if (html.Contains("<script>")) throw new Exception("XSS harus di-encode");

Console.WriteLine("LULUS PrApprovalHtmlRenderer");
