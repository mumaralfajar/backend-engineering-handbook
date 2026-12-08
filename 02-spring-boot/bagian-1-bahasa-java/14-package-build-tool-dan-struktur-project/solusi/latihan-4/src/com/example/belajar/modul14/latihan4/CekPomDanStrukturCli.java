package com.example.belajar.modul14.latihan4;

import java.nio.file.Files;
import java.nio.file.Path;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

public final class CekPomDanStrukturCli {
    private CekPomDanStrukturCli() {}

    public static void main(String[] args) {
        if (args.length != 1) {
            System.err.println("Pemakaian: CekPomDanStrukturCli <folder-project-maven>");
            System.exit(2);
        }

        Path root = Path.of(args[0]);
        Path pom = root.resolve("pom.xml");
        Path srcMainJava = root.resolve("src").resolve("main").resolve("java");

        if (!Files.isRegularFile(pom) || !Files.isDirectory(srcMainJava)) {
            System.err.println("pom.xml atau src/main/java tidak ditemukan di " + root);
            System.exit(2);
        }

        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            Document doc = factory.newDocumentBuilder().parse(pom.toFile());
            Element proyek = doc.getDocumentElement();

            String g = teksAnakLangsung(proyek, "groupId");
            String a = teksAnakLangsung(proyek, "artifactId");
            String v = teksAnakLangsung(proyek, "version");

            if (g.isEmpty() || a.isEmpty() || v.isEmpty()) {
                System.err.println("Koordinat GAV tidak lengkap di pom.xml");
                System.exit(2);
            }

            System.out.println("KOORDINAT=" + g + ":" + a + ":" + v + " | STRUKTUR_OK");
        } catch (Exception ex) {
            System.err.println("Gagal membaca pom.xml: " + ex.getMessage());
            System.exit(2);
        }
    }

    private static String teksAnakLangsung(Element parent, String tag) {
        NodeList nodes = parent.getChildNodes();
        for (int i = 0; i < nodes.getLength(); i++) {
            if (nodes.item(i) instanceof Element el && el.getTagName().equals(tag)) {
                return el.getTextContent().trim();
            }
        }
        return "";
    }
}
