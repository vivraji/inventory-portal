"""Negative verdicts must never become positive relationships. No AI or storage."""
import itertools
import json
import unittest

import intelligence as intel


def record(name, **identity):
    return {'name':name,'model':'','catalog_data':json.dumps({'identity':identity})}


def finding(verdict='different', **changes):
    return {'classification':verdict,'confidence':'high','reason':'Provider says '+verdict,
            'differences':[],'missing_evidence':[],'existing_identity':{},'can_merge':verdict=='exact',**changes}


def opinion(verdict, provider='claude', **changes):
    return {'provider':provider,'status':'ok','classification':verdict,'confidence':'high',
            'reason':'Provider says '+verdict,'existing_identity':{},**changes}


class MatchingPolicyTests(unittest.TestCase):
    def test_unrelated_component_functions_are_different_in_both_directions(self):
        pairs=[('Robot vacuum LiDAR assembly','TFT LCD display'),('Ultrasonic distance sensor','OLED display'),
               ('Capacitor','Resistor'),('Motor driver module','Temperature sensor'),
               ('Hall sensor module','Sound sensor module'),('ESP32-C3 DevKit','TFT LCD display')]
        for first,second in pairs:
            for a,b in ((first,second),(second,first)):
                with self.subTest(a=a,b=b):
                    self.assertEqual(intel.relation_guard(record(a),record(b))[0],'different')

    def test_specification_differences_without_family_evidence_are_not_related(self):
        for field in ('function','interfaces','revision','module','electrical_rating','flash'):
            with self.subTest(field=field):
                self.assertEqual(intel.relation_guard(record('Unknown assembly',**{field:'A'}),record('Unknown board',**{field:'B'}))[0],'uncertain')

    def test_negative_and_uncertain_verdicts_never_upgrade_for_board_variants(self):
        left=record('ESP32-C3 Mini',chip='ESP32-C3',form_factor='Mini')
        right=record('ESP32-C3 DevKit',chip='ESP32-C3',form_factor='DevKit')
        for verdict in ('different','uncertain'):
            result=intel.evaluate_finding(left,right,finding(verdict))
            self.assertEqual(result['classification'],verdict);self.assertFalse(result['can_merge'])

    def test_every_provider_failure_and_disagreement_cannot_produce_positive_match(self):
        left=record('ESP32-C3 Mini',chip='ESP32-C3')
        right=record('ESP32-C3 DevKit',chip='ESP32-C3')
        for a,b in itertools.product(('exact','related','different','uncertain'),repeat=2):
            result=intel.evaluate_finding(left,right,finding(a),[opinion(a),opinion(b,'openai')])
            if a!=b:
                self.assertNotIn(result['classification'],('exact','related'),(a,b,result))
                self.assertEqual(result['confidence'],'unknown')
                self.assertFalse(result['can_merge'])
        for a in ('exact','related','different','uncertain'):
            result=intel.evaluate_finding(left,right,finding(a),[opinion(a),{'provider':'openai','status':'error','error':'ValidationError'}])
            self.assertNotIn(result['classification'],('exact','related'));self.assertFalse(result['review_complete'])
            self.assertEqual(result['confidence'],'unknown');self.assertFalse(result['can_merge'])

    def test_lidar_lcd_incident_remains_excluded_even_with_bad_prior_verdict(self):
        left=record('Robot vacuum LiDAR scanner assembly',form_factor='cylindrical motor housing',function='possibly laser distance sensing',interfaces='5-wire pigtail')
        right=record('2 inch TFT LCD display ST7735',chip='ST7789',board='older display board',function='color LCD display',interfaces='SPI')
        result=intel.evaluate_finding(left,right,finding('related'),[opinion('different'),{'provider':'openai','status':'error','error':'ValidationError'}])
        self.assertEqual(result['classification'],'different');self.assertFalse(result['can_merge'])
        self.assertEqual(result['confidence'],'unknown');self.assertTrue(result['identity_warnings'])

    def test_conflicting_saved_and_observed_identity_cannot_authorize_exact(self):
        left=record('Display ST7735',chip='ST7735')
        right=record('Display ST7735',chip='ST7789')
        result=intel.evaluate_finding(left,right,finding('exact',existing_identity={'chip':'ST7735'}))
        self.assertEqual(result['classification'],'uncertain');self.assertFalse(result['can_merge'])
        self.assertEqual(result['confidence'],'unknown')

    def test_known_same_chip_form_factor_variants_still_separate_stock(self):
        left=record('ESP32-C3 Mini',chip='ESP32-C3',form_factor='Mini')
        right=record('ESP32-C3 DevKit',chip='ESP32-C3',form_factor='DevKit')
        self.assertEqual(intel.relation_guard(left,right)[0],'related')
        result=intel.evaluate_finding(left,right,finding('related'))
        self.assertEqual(result['classification'],'related');self.assertFalse(result['can_merge'])

    def test_shared_mcu_and_category_do_not_link_different_sensor_functions(self):
        left={**record('ESP32-C3 humidity sensor',chip='ESP32-C3'),'category':'Microcontroller Boards'}
        right={**record('ESP32-C3 pressure sensor',chip='ESP32-C3'),'category':'Microcontroller Boards'}
        self.assertEqual(intel.relation_guard(left,right)[0],'different')

    def test_generic_chip_and_partial_board_names_cannot_anchor_exact_merge(self):
        for board,other in [('ESP32-C3','ESP32-C3'),('CustomBoard','CustomBoardPlus')]:
            left=record('Controller',board=board,chip='ESP32-C3')
            right=record('Controller',board=other,chip='ESP32-C3')
            self.assertFalse(intel.exact_anchor(left,right,{'board':other}))

    def test_related_confidence_cannot_exceed_the_weaker_independent_review(self):
        left=record('ESP32-C3 Mini',chip='ESP32-C3')
        right=record('ESP32-C3 DevKit',chip='ESP32-C3')
        for confidence in ('unknown','low','medium'):
            result=intel.evaluate_finding(left,right,finding('related'),[opinion('related'),opinion('related','openai',confidence=confidence)])
            self.assertNotEqual(result['confidence'],'high')
            self.assertEqual(result['classification'],'uncertain')

    def test_generic_support_ic_labels_are_not_a_specific_product_identifier(self):
        left={**record('Unmarked enclosure'),'model':'LM393 comparator module'}
        right={**record('Unmarked board'),'model':'LM393 comparator module'}
        self.assertFalse(intel.related_anchor(left,right))
        self.assertFalse(intel.exact_anchor(left,right,{'board':'LM393 comparator module'}))
        result=intel.evaluate_finding(left,right,finding('related'))
        self.assertEqual(result['classification'],'uncertain');self.assertFalse(result['can_merge'])


if __name__=='__main__':unittest.main()
